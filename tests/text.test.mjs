import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decodeEntities,
  nameKey,
  oneLine,
  plainText,
  unbroken,
  unbrokenNames,
  webUrl,
} from "../text.js";

test("feed text is stripped of markup and fully entity-decoded", () => {
  assert.equal(plainText("Hall &#038; Oates"), "Hall & Oates");
  assert.equal(plainText("Guns N&#8217; Roses"), "Guns N’ Roses");
  assert.equal(plainText("<em>Sold</em> &ndash; out &hellip;"), "Sold – out …");
  assert.equal(plainText("&#x1F3B8; night"), "🎸 night");
  assert.equal(plainText("<p>Her <em>Low Water</em>, out</p><p>now</p>"), "Her Low Water, out now");
  assert.equal(
    plainText("&lt;script&gt;"),
    "<script>",
    "decoded text is never re-parsed as markup",
  );
  assert.equal(plainText("  A \n  B "), "A B");
  assert.equal(plainText("&bogus; &#0;"), "&bogus; &#0;");
});

test("only web links survive; http only where allowed", () => {
  assert.equal(webUrl("https://tickets.test/x"), "https://tickets.test/x");
  assert.equal(webUrl("javascript:alert(1)"), "");
  assert.equal(webUrl("data:text/html,hi"), "");
  assert.equal(webUrl("/relative"), "");
  assert.equal(webUrl(undefined), "");
});

test("http links pass only where they are allowed", () => {
  assert.equal(webUrl("http://old-venue.test/"), "");
  assert.equal(webUrl("http://old-venue.test/", { http: true }), "http://old-venue.test/");
});

test("fields become one tidy line, and only text counts", () => {
  assert.equal(oneLine("  The Fall  Member\n Drive "), "The Fall Member Drive");
  assert.equal(oneLine("abcdef", 3), "abc");
  assert.equal(oneLine(42), "42");
  assert.equal(oneLine({ text: "x" }), "");
  assert.equal(oneLine(null), "");
  assert.equal(decodeEntities("Hall &amp; Oates"), "Hall & Oates");
});

test("names compare without case, accents, punctuation or a leading The", () => {
  for (const [one, other] of [
    ["The Beths", "beths"],
    ["Beyoncé", "Beyonce"],
    ["Hall & Oates", "Hall and Oates"],
    ["Florence + The Machine", "Florence & The Machine"],
    ["R.E.M.", "REM"],
    ["Guns N' Roses", "Guns N’ Roses"],
    ["Jay-Z", "Jay Z"],
  ])
    assert.equal(nameKey(one), nameKey(other), one);
  assert.notEqual(nameKey("Bright Eyes"), nameKey("Bright Eyes & Friends"));
  assert.equal(
    nameKey("宇多田ヒカル"),
    "宇多田ヒカル".normalize("NFKD").toLowerCase(),
    "any script",
  );
  assert.equal(nameKey(null), "");
});

test("a count of one is singular", async () => {
  const { counted } = await import("../text.js");
  assert.equal(counted(1, "saved shows"), "1 saved show");
  assert.equal(counted(2, "saved shows"), "2 saved shows");
  assert.equal(counted(1, "saved stories"), "1 saved story");
  assert.equal(counted(0, "matching airings"), "0 matching airings");
  assert.equal(counted(1187, "concerts"), "1,187 concerts");
});

test("short phrases and names hold together; long ones can still wrap", () => {
  assert.equal(unbroken("All ages"), "All\u00a0ages");
  assert.equal(unbroken("The First Unitarian Church"), "The First Unitarian Church");
  assert.equal(
    unbrokenNames("Kristen Kurtis & Bob Bumbera"),
    "Kristen\u00a0Kurtis & Bob\u00a0Bumbera",
  );
  assert.equal(unbrokenNames(undefined), "");
});

test("search folds case, accents and curly apostrophes", async () => {
  const { searchFold } = await import("../text.js");
  assert.equal(searchFold("Sinéad O’Connor"), "sinead o'connor");
  assert.ok(searchFold("Beyoncé “Live”").includes('"live"'));
});
