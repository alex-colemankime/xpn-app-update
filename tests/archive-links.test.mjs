// An archived broadcast's audio (archive.js): xpn.org gives out a link when
// asked by the broadcast's id, and the lists come from the shows' pages. Its
// own file, so the archive's shared state starts empty.
import { test } from "node:test";
import assert from "node:assert/strict";

// What xpn.org serves, by address; a test changes it as the site would.
const site = {};
globalThis.fetch = async (url) =>
  site[url] === undefined ? new Response("", { status: 503 }) : new Response(site[url]);

const { findAudio, getArchive, loadArchive, needsLink } = await import("../archive.js");
const LOOKUP = "https://tools.xpn.org/xpnRecast/v3/content.php?id=";

test("a broadcast's audio is asked for by its id, and again once the link is old", async () => {
  const episode = { id: "9f6e 24a0", show: "sleepyhollow", audio: "" };
  assert.ok(needsLink(episode));
  site[`${LOOKUP}9f6e%2024a0`] = JSON.stringify({
    url: "https://media.example/a.mp3?key=1",
    duration: "14388",
    author: "someone@example.org",
  });
  const found = await findAudio(episode);
  assert.deepEqual(Object.keys(found), ["audio", "askedAt", "duration"], "and nothing else");
  assert.equal(found.audio, "https://media.example/a.mp3?key=1");
  assert.equal(found.duration, 14388);
  assert.equal(needsLink({ ...episode, ...found }), false);
  assert.ok(needsLink({ ...episode, ...found }, Date.now() + 4.1 * 3600000));
  assert.equal(needsLink({ audio: "https://podcast.example/a.mp3" }), false, "a podcast's own");
});

test("a broadcast xpn.org no longer has is gone; no answer is not", async () => {
  site[`${LOOKUP}old`] = JSON.stringify({ url: null });
  await assert.rejects(findAudio({ id: "old" }), { reason: "gone" });
  await assert.rejects(findAudio({ id: "down" }), { reason: "unanswered" });
  site[`${LOOKUP}odd`] = "<html>Maintenance</html>";
  await assert.rejects(findAudio({ id: "odd" }), { reason: "unanswered" });
});

test("a show whose page fails keeps its episodes, and the archive tries again soon", async () => {
  const listed = (show) => getArchive().episodes.filter((e) => e.show === show).length;
  const broadcast = (title, id) =>
    `<button data-track-guid="${id}" data-track-url="" data-track-title="${title}"></button>`;
  const FUNKY = "https://xpn.org/program/funky-friday/";
  site["https://xpn.org/program/sleepy-hollow/"] = broadcast("Sleepy Hollow - 10.11.2026", "s1");
  site[FUNKY] = broadcast("Funky Friday - 10.09.2026", "f1");
  await loadArchive({ force: true });
  assert.equal(listed("funky"), 1);

  delete site[FUNKY];
  await loadArchive({ force: true });
  assert.equal(listed("sleepyhollow"), 1);
  assert.equal(listed("funky"), 1, "a failed read leaves the list in place");
  assert.equal(getArchive().complete, false);
  assert.equal(getArchive().loading, false);
});

test("a show page that answers with no broadcasts keeps the ones it had", async () => {
  const listed = (show) => getArchive().episodes.filter((e) => e.show === show).length;
  const FUNKY = "https://xpn.org/program/funky-friday/";
  site[FUNKY] =
    `<button data-track-guid="f2" data-track-url="" data-track-title="Funky Friday - 10.16.2026"></button>`;
  await loadArchive({ force: true });
  assert.equal(listed("funky"), 1);
  site[FUNKY] = "<html><body>Nothing here today</body></html>";
  await loadArchive({ force: true });
  assert.equal(listed("funky"), 1, "an empty answer isn't taken as an empty archive");
  assert.equal(getArchive().complete, false, "and it's tried again soon");
});
