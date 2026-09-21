import { ArrowUpRight, MessageSquare } from "lucide-react";
import { frontDeskUrl } from "./links";

export default function FrontDeskCard() {
  return (
    <aside className="front-desk-card" aria-label="AI Front Desk">
      <a
        href={frontDeskUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="front-desk-art"
        aria-label="Open AI Front Desk in a new tab"
      >
        <img
          src="/images/front-desk.jpg"
          width="1456"
          height="816"
          loading="lazy"
          alt="An illustrated robot ready to help at a warmly lit desk"
        />
        <span>
          <MessageSquare size={16} /> DIGITAL DROPKICK / AI FRONT DESK
        </span>
      </a>
      <div className="front-desk-copy">
        <span className="eyebrow">A LITTLE HELP FINDING THE NEXT STEP</span>
        <h2>Questions? Pull up a chair.</h2>
        <p>
          Ask about our services, talk through a technology problem, or find the
          right place to start.
        </p>
        <a
          href={frontDeskUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="button quiet"
        >
          Ask the AI Front Desk <ArrowUpRight size={17} />
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
        <p className="fine">
          Opens in a new tab so you can keep your place here. Front Desk cannot
          see your private work record.
        </p>
      </div>
    </aside>
  );
}
