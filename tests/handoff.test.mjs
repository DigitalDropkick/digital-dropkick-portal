import { test } from "node:test";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import QRCode from "qrcode";
import { jobLinks, makeQr, qrOptions, ticketDocument } from "../src/links.ts";

const id = "c9a1c798-a03b-4dbd-813d-1077c3f2b23a";
test("customer and bench QR images decode to distinct authenticated routes in their own environment", async () => {
  for (const origin of [
    "https://portal.digital-dropkick.com",
    "https://portal-staging.digital-dropkick.com",
    "http://127.0.0.1:8797",
  ]) {
    const links = jobLinks(origin, id);
    assert.equal(links.customer, `${origin}/work/${id}`);
    assert.equal(links.staff, `${origin}/staff/jobs/${id}`);
    for (const url of Object.values(links)) {
      const qr = await makeQr(url);
      const png = PNG.sync.read(Buffer.from(qr.png.split(",")[1], "base64"));
      const decoded = jsQR(
        new Uint8ClampedArray(png.data),
        png.width,
        png.height,
      );
      assert.equal(decoded?.data, url);
      const modules = QRCode.create(url, qrOptions).modules.size;
      const quiet = Math.floor((png.width / (modules + 8)) * 4);
      for (let y = 0; y < png.height; y++)
        for (let x = 0; x < png.width; x++) {
          if (
            x < quiet ||
            y < quiet ||
            x >= png.width - quiet ||
            y >= png.height - quiet
          ) {
            const pixel = (y * png.width + x) * 4;
            assert.equal(png.data[pixel], 255);
            assert.equal(png.data[pixel + 1], 255);
            assert.equal(png.data[pixel + 2], 255);
          }
        }
      assert.match(qr.svg, /<svg/);
    }
    assert.notEqual(
      links.customer,
      jobLinks(origin, "d9a1c798-a03b-4dbd-813d-1077c3f2b23a").customer,
    );
  }
});

test("sharing rejects malformed identifiers, credentials and insecure non-local origins", () => {
  for (const origin of [
    "javascript:alert(1)",
    "http://portal.digital-dropkick.com",
    "https://name:password@example.test",
    "https://example.test/work",
    "https://example.test/?email=private",
  ]) {
    assert.throws(() => jobLinks(origin, id));
  }
  for (const invalid of ["../staff", "", `${id}?token=private`, "<script>"])
    assert.throws(() =>
      jobLinks("https://portal.digital-dropkick.com", invalid),
    );
});

test("customer print uses an explicit field allowlist and escapes user-controlled text", async () => {
  const url = jobLinks("https://portal.digital-dropkick.com", id).customer;
  const qr = await makeQr(url);
  const html = ticketDocument(
    {
      reference: "DD-C9A1C798",
      label: '<script>alert("x")</script>',
      createdAt: "2026-09-21T12:00:00Z",
      url,
      kind: "customer",
      internalNotes: "DO-NOT-PRINT",
      customer_email: "PRIVATE-ADDRESS",
      rawRecord: { secret: "PRIVATE-RECORD" },
    },
    qr.png,
  );
  assert.ok(html.includes(url));
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(
    html,
    /<script|\/staff|DO-NOT-PRINT|PRIVATE-ADDRESS|PRIVATE-RECORD/,
  );
  assert.match(html, /Sign in with the email you gave the shop/);
  assert.throws(() =>
    ticketDocument({
      reference: "DD-C9A1C798",
      label: "Laptop",
      createdAt: "2026-09-21",
      url,
      kind: "customer",
    }),
  );
});

test("no-email customer ticket explains assisted contact and contains no QR or login claim", () => {
  const html = ticketDocument({
    reference: "DD-C9A1C798",
    label: "Phone service",
    createdAt: "2026-09-21",
    url: null,
    kind: "customer",
  });
  assert.match(html, /online tracking is not set up/i);
  assert.match(html, /502-427-9894/);
  assert.doesNotMatch(html, /<img|Sign in|\/work\//);
});
