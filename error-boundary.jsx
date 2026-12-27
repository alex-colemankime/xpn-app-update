import { Component } from "react";
import { LISTEN_URL } from "./links.js";

// Something under it fails to draw, or its code can't load (the connection
// dropped, on the web): it shows `fallback` in its place, or nothing, and the
// rest of the app carries on. The stream is a plain <audio> element outside
// React, so it plays on whatever fails.
export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const reload = () => window.location.reload();

// In place of the whole app.
export const AppError = () => (
  <div className="app-error" role="alert">
    <h1>Something went wrong</h1>
    <p>
      The app hit an unexpected error. Any audio already playing continues; reloading should restore
      the screen.
    </p>
    <div className="app-error-actions">
      <button className="primary-button" onClick={reload}>
        Reload the app
      </button>
      <a className="text-button" href={LISTEN_URL} target="_blank" rel="noreferrer">
        Listen on xpn.org
      </a>
    </div>
  </div>
);

// In place of one screen.
export const ScreenError = () => (
  <div className="screen-error" role="alert">
    <p>This screen didn’t load. Reloading the app should bring it back.</p>
    <button className="secondary-button" onClick={reload}>
      Reload the app
    </button>
  </div>
);
