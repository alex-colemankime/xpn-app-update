import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// The browser tests run Chrome, which can't show this: on iOS 26.0 a menu
// whose styles have position-try stops just below the screen as it opens,
// and on an iPad the page stops answering.
test("no style lets the browser choose which side a menu opens on", () => {
  const styles = new URL("../styles/", import.meta.url);
  for (const name of readdirSync(styles).filter((n) => n.endsWith(".css"))) {
    assert.doesNotMatch(
      readFileSync(new URL(name, styles), "utf8"),
      /position-try[\w-]*\s*:/,
      name,
    );
  }
});
