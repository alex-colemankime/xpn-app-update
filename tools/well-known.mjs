// The files xpn.org hosts so its links open the app (native/well-known),
// filled in with WXPN's real identities and checked, ready to upload to
// https://xpn.org/.well-known/ (and www.):
//
//   APPLE_TEAM_ID=ABCDE12345 \
//   ANDROID_CERT_SHA256=AB:CD:…(32 pairs) \
//   node tools/well-known.mjs out/well-known
//
// APPLE_TEAM_ID: Apple Developer › Membership details. ANDROID_CERT_SHA256:
// Play Console › Test and release › App integrity › App signing key
// certificate (the Play signing key, not the upload key). Several Android
// fingerprints may be given, separated by commas.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = new URL("../native/well-known/", import.meta.url);
const out = process.argv[2];
const team = (process.env.APPLE_TEAM_ID || "").trim();
const prints = (process.env.ANDROID_CERT_SHA256 || "")
  .split(",")
  .map((p) => p.trim().toUpperCase())
  .filter(Boolean);

export const validTeamId = (id) => /^[A-Z0-9]{10}$/.test(id);
export const validFingerprint = (fp) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp);

const problems = [];
if (!out) problems.push("Give the folder to write to.");
if (!validTeamId(team)) problems.push("APPLE_TEAM_ID must be the 10-character Team ID.");
if (!prints.length || !prints.every(validFingerprint))
  problems.push("ANDROID_CERT_SHA256 must be SHA-256 fingerprints as 32 colon-separated pairs.");
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const apple = JSON.parse(readFileSync(new URL("apple-app-site-association", source), "utf8"));
for (const detail of apple.applinks.details) {
  detail.appIDs = detail.appIDs.map((id) => id.replace(/^TEAMID\./, `${team}.`));
}
const android = JSON.parse(readFileSync(new URL("assetlinks.json", source), "utf8"));
for (const entry of android) entry.target.sha256_cert_fingerprints = prints;

mkdirSync(out, { recursive: true });
// No file extension for Apple's; both are served as application/json.
writeFileSync(join(out, "apple-app-site-association"), `${JSON.stringify(apple, null, 2)}\n`);
writeFileSync(join(out, "assetlinks.json"), `${JSON.stringify(android, null, 2)}\n`);
console.log(`Wrote ${out}/apple-app-site-association and ${out}/assetlinks.json.`);
