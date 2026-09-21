import assert from "node:assert/strict";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import jsQR from "jsqr";

const origin = `http://127.0.0.1:${Number(process.env.PORTAL_DEV_PORT || 8787)}`;
const config = await fetch(`${origin}/api/config`).then((r) => r.json());
assert.equal(
  config.local,
  true,
  "This browser suite is for fictional local fixtures only.",
);
assert.equal(config.publicOrigin, origin);
const folder = "test-results/handoff";
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROME_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH }
    : {}),
});
const results = [];
const errors = [];
const check = async (name, task) => {
  await task();
  results.push(name);
  console.log(`PASS ${name}`);
};
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  permissions: ["clipboard-read", "clipboard-write"],
});
await context.addInitScript(() => {
  window.print = () => {
    window.__printed = true;
    window.dispatchEvent(new Event("afterprint"));
  };
});
const page = await context.newPage();
page.on("pageerror", (error) => errors.push(error.message));
const decode = (value) => {
  const png = PNG.sync.read(Buffer.from(value.split(",")[1], "base64"));
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
};
async function signIn(email) {
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page
    .getByRole("button", { name: "Send sign-in code", exact: true })
    .click();
  await page.locator(".local-code strong").waitFor();
  const code = await page.locator(".local-code strong").textContent();
  await page.getByLabel("Sign-in code", { exact: true }).fill(code);
  await page
    .getByRole("button", { name: "Verify & continue", exact: true })
    .click();
  await page.locator(".signin").waitFor({ state: "detached" });
}
const staffHeaders = { "X-Local-Staff": "preview" };
const jobs = await fetch(`${origin}/api/staff/jobs`, { headers: staffHeaders })
  .then((r) => r.json())
  .then((d) => d.jobs);
const laptop = jobs.find((j) => j.category === "laptop");
const walkin = jobs.find((j) => j.category === "phone");
assert.ok(laptop && walkin, "Run seed:local first.");
const jobUrl = `${origin}/work/${laptop.id}`;
const before = await fetch(`${origin}/api/staff/jobs/${laptop.id}`, {
  headers: staffHeaders,
}).then((r) => r.json());
try {
  await check(
    "logo, Front Desk image and responsive portal at 320/390/768/1440",
    async () => {
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 950 });
        await page.goto(origin);
        await page.locator(".front-desk-card").waitFor();
        await page.locator(".front-desk-card").scrollIntoViewIfNeeded();
        await page.waitForFunction(() =>
          [...document.images].every(
            (img) => img.complete && img.naturalWidth > 0,
          ),
        );
        assert.ok(await page.locator(".portal-logo").isVisible());
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          `Overflow at ${width}`,
        );
        const chat = page.getByRole("link", { name: /Ask the AI Front Desk/ });
        assert.equal(
          await chat.getAttribute("href"),
          "https://digital-dropkick.com/chat/",
        );
        assert.equal(await chat.getAttribute("target"), "_blank");
        assert.equal(await chat.getAttribute("rel"), "noopener noreferrer");
        await page.screenshot({
          path: `${folder}/portal-${width}.png`,
          fullPage: true,
        });
      }
    },
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await check(
    "staff handoff contains the customer QR, copy/share and valid PNG/SVG downloads",
    async () => {
      await page.goto(`${origin}/staff/jobs/${laptop.id}`);
      await page
        .getByRole("button", { name: "Customer handoff", exact: true })
        .click();
      await page.locator("dialog .handoff-preview img").waitFor();
      assert.equal(
        decode(await page.locator("dialog img").getAttribute("src")),
        jobUrl,
      );
      assert.equal(
        await page.getByLabel("Customer link", { exact: true }).inputValue(),
        jobUrl,
      );
      await page
        .getByRole("button", { name: "Copy customer link", exact: true })
        .click();
      assert.equal(
        await page.evaluate(() => navigator.clipboard.readText()),
        jobUrl,
      );
      await page
        .getByRole("button", { name: "Copy message", exact: true })
        .click();
      assert.ok(
        (await page.evaluate(() => navigator.clipboard.readText())).includes(
          jobUrl,
        ),
      );
      assert.doesNotMatch(
        await page
          .getByRole("link", { name: "Draft email" })
          .getAttribute("href"),
        /\/staff/,
      );
      for (const format of ["PNG", "SVG"]) {
        const waiting = page.waitForEvent("download");
        await page
          .getByRole("button", { name: `QR · ${format}`, exact: true })
          .click();
        const download = await waiting;
        const file = `${folder}/customer-qr.${format.toLowerCase()}`;
        await download.saveAs(file);
        const data = await readFile(file);
        if (format === "PNG")
          assert.equal(
            decode(`data:image/png;base64,${data.toString("base64")}`),
            jobUrl,
          );
        else assert.match(data.toString(), /<svg/);
      }
      await page.screenshot({
        path: `${folder}/customer-handoff.png`,
        fullPage: true,
      });
    },
  );
  await check(
    "printing creates a separate customer-only document, with a scannable QR",
    async () => {
      await page
        .getByRole("button", { name: "Print customer ticket", exact: true })
        .click();
      await page.waitForFunction(
        () =>
          document.querySelector("[data-ticket-print]")?.contentWindow
            ?.__printed,
      );
      const frame = page
        .frames()
        .find((frame) => frame.url() === "about:srcdoc");
      const html = await frame.content();
      assert.ok(html.includes(jobUrl));
      assert.doesNotMatch(
        html,
        /\/staff|Sample internal note|avery@example\.test|addam@|confirm the preferred operating system/,
      );
      assert.equal(
        decode(await frame.locator("img").getAttribute("src")),
        jobUrl,
      );
      await writeFile(`${folder}/customer-ticket.html`, html);
      const printPage = await context.newPage();
      await printPage.setContent(html);
      await printPage.pdf({
        path: `${folder}/customer-ticket-letter.pdf`,
        format: "Letter",
        printBackground: true,
      });
      await printPage.pdf({
        path: `${folder}/customer-ticket-a4.pdf`,
        format: "A4",
        printBackground: true,
      });
      await printPage.close();
    },
  );
  await check(
    "bench label is clearly marked and decodes only to the staff route",
    async () => {
      await page
        .getByRole("button", { name: "Shop bench label", exact: true })
        .click();
      await page.waitForFunction(
        () =>
          document.querySelector("dialog img")?.complete &&
          document
            .querySelector("dialog .ticket-link")
            ?.value.includes("/staff/jobs/"),
      );
      await page.locator("dialog img").waitFor();
      assert.equal(
        decode(await page.locator("dialog img").getAttribute("src")),
        `${origin}/staff/jobs/${laptop.id}`,
      );
      assert.ok(
        await page
          .getByText("SHOP USE · STAFF SIGN-IN REQUIRED", { exact: true })
          .isVisible(),
      );
      assert.equal(
        await page.getByRole("link", { name: "Draft email" }).count(),
        0,
      );
      await page
        .getByRole("button", { name: "Print bench label", exact: true })
        .click();
      await page.waitForFunction(
        () =>
          document.querySelector("[data-ticket-print]")?.contentWindow
            ?.__printed,
      );
      const frame = page
        .frames()
        .find((frame) => frame.url() === "about:srcdoc");
      await writeFile(`${folder}/bench-label.html`, await frame.content());
      await page.getByRole("button", { name: "Close ticket" }).click();
      assert.ok(
        await page
          .getByRole("button", { name: "Customer handoff", exact: true })
          .evaluate((el) => el === document.activeElement),
      );
    },
  );
  await check(
    "no-email walk-in gets an honest assisted-contact ticket",
    async () => {
      await page.goto(`${origin}/staff/jobs/${walkin.id}`);
      await page
        .getByRole("button", { name: "Customer handoff", exact: true })
        .click();
      await page.locator("dialog[open]").waitFor();
      assert.match(
        await page.locator(".handoff-preview").textContent(),
        /Online tracking is not set up/,
      );
      assert.equal(await page.locator("dialog img").count(), 0);
      assert.equal(
        await page.getByRole("button", { name: "Copy customer link" }).count(),
        0,
      );
      await page
        .getByRole("button", { name: "Print customer ticket", exact: true })
        .click();
      await page.waitForFunction(
        () =>
          document.querySelector("[data-ticket-print]")?.contentWindow
            ?.__printed,
      );
      const frame = page
        .frames()
        .find((frame) => frame.url() === "about:srcdoc");
      assert.doesNotMatch(await frame.content(), /<img|\/work\//);
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("dialog[open]").count(), 0);
    },
  );
  await check(
    "QR deep link survives real local email-code sign-in and refresh",
    async () => {
      await page.goto(jobUrl);
      await signIn("avery@example.test");
      await page
        .getByRole("button", { name: "Save / print my ticket", exact: true })
        .waitFor();
      assert.equal(page.url(), jobUrl);
      await page.reload();
      await page
        .getByRole("button", { name: "Save / print my ticket", exact: true })
        .waitFor();
      assert.equal(page.url(), jobUrl);
      await page
        .getByRole("button", { name: "Save / print my ticket", exact: true })
        .click();
      await page.locator("dialog img").waitFor();
      assert.equal(
        await page.getByRole("button", { name: "Shop bench label" }).count(),
        0,
      );
      await page.keyboard.press("Escape");
    },
  );
  await check(
    "expired session returns to sign-in without losing the job or unsent message",
    async () => {
      await page
        .getByLabel("Send the shop a message")
        .fill("Fictional unsent draft survives sign-in.");
      await context.clearCookies();
      await page.getByRole("button", { name: "Refresh", exact: true }).click();
      await page.getByLabel("Email address", { exact: true }).waitFor();
      assert.equal(page.url(), jobUrl);
      await signIn("avery@example.test");
      assert.equal(
        await page.getByLabel("Send the shop a message").inputValue(),
        "Fictional unsent draft survives sign-in.",
      );
    },
  );
  await check(
    "another customer cannot read this job and can switch email at the same deep link",
    async () => {
      await context.clearCookies();
      await page.goto(jobUrl);
      await signIn("other@example.test");
      await page
        .getByRole("button", { name: "Use another email", exact: true })
        .waitFor();
      assert.equal(
        await page
          .getByRole("button", { name: "Save / print my ticket" })
          .count(),
        0,
      );
      assert.doesNotMatch(
        await page.locator("main").textContent(),
        /avery@example\.test|Lenovo ThinkPad T14/,
      );
      await page
        .getByRole("button", { name: "Use another email", exact: true })
        .click();
      await page.getByLabel("Email address", { exact: true }).waitFor();
      assert.equal(page.url(), jobUrl);
      await signIn("avery@example.test");
      await page
        .getByRole("button", { name: "Save / print my ticket", exact: true })
        .waitFor();
    },
  );
  await check(
    "copy failure leaves a selectable link and the dialog stays usable on mobile",
    async () => {
      await page.setViewportSize({ width: 320, height: 700 });
      await page
        .getByRole("button", { name: "Save / print my ticket", exact: true })
        .click();
      await page.locator("dialog img").waitFor();
      await page.evaluate(() => {
        Object.defineProperty(navigator.clipboard, "writeText", {
          configurable: true,
          value: () => Promise.reject(new Error("Denied in test")),
        });
      });
      await page
        .getByRole("button", { name: "Copy customer link", exact: true })
        .click();
      await page
        .getByRole("alert")
        .filter({ hasText: "Copy is unavailable" })
        .waitFor();
      assert.equal(
        await page.getByLabel("Customer link", { exact: true }).inputValue(),
        jobUrl,
      );
      assert.ok(
        await page
          .locator("dialog")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      await page.screenshot({
        path: `${folder}/handoff-mobile.png`,
        fullPage: true,
      });
      await page.keyboard.press("Escape");
    },
  );
  await check(
    "handoff/scan operations do not mutate jobs or create notification duplicates",
    async () => {
      const after = await fetch(`${origin}/api/staff/jobs/${laptop.id}`, {
        headers: staffHeaders,
      }).then((r) => r.json());
      assert.equal(after.job.version, before.job.version);
      assert.equal(after.events.length, before.events.length);
      assert.equal(after.notifications.length, before.notifications.length);
      assert.deepEqual(errors, []);
    },
  );
  await writeFile(
    `${folder}/results.json`,
    JSON.stringify(
      {
        results,
        count: results.length,
        realPrinterVerified: false,
        physicalDevicesVerified: false,
      },
      null,
      2,
    ),
  );
  console.log(
    `${results.length} browser groups passed; local fixtures only. Print PDFs are browser output, not physical printer proof.`,
  );
} catch (error) {
  await page
    .screenshot({ path: `${folder}/failure.png`, fullPage: true })
    .catch(() => {});
  throw error;
} finally {
  await browser.close();
}
