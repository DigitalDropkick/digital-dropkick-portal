import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "./styles.css";
import App from "./App";
class Boundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="shell">
        <div className="panel empty">
          <h1>Let’s try that again.</h1>
          <p>
            The page could not finish loading. Reload to reconnect to your work.
          </p>
          <button className="button primary" onClick={() => location.reload()}>
            Reload portal
          </button>
          <a href="mailto:addam@digital-dropkick.com">
            Contact Digital Dropkick
          </a>
        </div>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <App />
  </Boundary>,
);
