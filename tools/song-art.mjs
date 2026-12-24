// A song's album artwork, for the tools that picture the app
// (capture-screens.mjs, the drawings of the lock screens and the car, and
// the widgets in the smoke tests). From SCREENS_ART (a folder of <title
// slug>.jpg, for working offline), else from Apple's catalog; or null.
//
//   node tools/song-art.mjs "Motion Sickness" "Phoebe Bridgers" cover.jpg
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export async function songArt({ title, artist }) {
  if (process.env.SCREENS_ART) {
    return readFile(`${process.env.SCREENS_ART}/${slug(title)}.jpg`).catch(() => null);
  }
  try {
    const term = encodeURIComponent(`${artist} ${title}`);
    const response = await fetch(
      `https://itunes.apple.com/search?term=${term}&entity=song&limit=15&country=US`,
    );
    const { results = [] } = await response.json();
    const same = (a, b) => slug(a || "") === slug(b);
    const hit =
      results.find((r) => same(r.trackName, title) && same(r.artistName, artist)) ||
      results.find((r) => same(r.trackName, title)) ||
      results.find((r) => same(r.artistName, artist));
    if (!hit?.artworkUrl100) return null;
    const image = await fetch(hit.artworkUrl100.replace("100x100bb", "600x600bb"));
    return image.ok ? Buffer.from(await image.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

// The same as an address a drawing can use, for the song every drawing
// shows. They can't be drawn without it.
export async function drawnArt(song) {
  const art = await songArt(song);
  if (!art) throw new Error(`No artwork for ${song.title}: check the network, or set SCREENS_ART`);
  return `data:image/jpeg;base64,${art.toString("base64")}`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [title, artist, file] = process.argv.slice(2);
  const art = await songArt({ title, artist });
  if (!art) throw new Error(`No artwork for ${title}`);
  await writeFile(file, art);
}
