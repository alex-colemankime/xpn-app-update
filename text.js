// Text and links that come from outside the app (feeds, WordPress, the
// station's updates file, Brightcove), made safe and tidy in one place.

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
};

// Entities decoded as characters, never as HTML. Unknown or invalid entities
// stay readable instead of throwing or injecting markup into the page.
export function decodeEntities(value) {
  return String(value ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff)
        ? String.fromCodePoint(n)
        : entity;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? entity;
  });
}

// Accents that reached the station's files as their separate bytes ("Bòrmanvs"
// as "BoÌ\u0080rmanvs", an apostrophe as "â\u0080\u0099"), put together again. A
// name that is already right ("Beyoncé") doesn't read as such bytes and stays.
export function ungarbled(text) {
  if (!/[\u0080-\u00ff]/.test(text) || /[^ -\u00ff]/.test(text)) return text;
  try {
    const bytes = Uint8Array.from(text, (letter) => letter.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).normalize();
  } catch {
    return text;
  }
}

// HTML as one line of plain text: tags stripped first, then entities
// decoded, so a decoded "<" can never be mistaken for markup. A tag stands
// for a space, except emphasis or a link ("<em>Low Water</em>, her album").
export function plainText(value) {
  const text = String(value ?? "").replace(/<\/?(?:a|b|em|i|strong)\b[^>]*>/gi, "");
  return decodeEntities(text.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

// A string field as one tidy line, at most `max` characters; anything that
// isn't text (a damaged file) is empty.
export function oneLine(value, max = Infinity) {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).replace(/\s+/g, " ").trim().slice(0, max);
}

// A link the app may open or load: https only, or http too where a site may
// still use it (`http: true`, for ticket links). Anything else (javascript:,
// data:, relative paths from a misconfigured feed) is dropped at the source.
export function webUrl(value, { http = false } = {}) {
  try {
    const url = new URL(String(value ?? "").trim());
    return url.protocol === "https:" || (http && url.protocol === "http:") ? url.href : "";
  } catch {
    return "";
  }
}

// Text as searched: case and accents folded, and curly apostrophes and
// quotes read as straight ones, so "sinead o'connor" finds "Sinéad O’Connor".
export function searchFold(text) {
  return String(text || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc`]/g, "'")
    .replace(/[\u201c\u201d]/g, '"');
}

// An artist's or a song's name as it can be compared across sources: no
// case, accents, a leading "The", or punctuation, which simply goes ("R.E.M."
// is "REM"); a hyphen or slash parts words; "&", "+" and "and" alike; letters
// of any script kept ("宇多田ヒカル"). "The Beths" and "Beths" match; "Bright
// Eyes" and "Bright Eyes & Friends" do not.
export function nameKey(name) {
  return String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&|\+/g, " and ")
    .replace(/[-\u2010-\u2015/_]+/g, " ")
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^the /, "");
}

// "1 saved show", "1,187 concerts": a count with its noun (given in the
// plural) made singular for one. Pure, so it can be tested.
export const counted = (n, plural) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? plural.replace(/ies$/, "y").replace(/s$/, "") : plural}`;

// Short phrases that shouldn't break across lines ("All ages", a host's
// name), their spaces made ones that hold. A longer one keeps its own, so it
// still wraps on a narrow screen.
export const unbroken = (phrase) =>
  phrase.length <= 16 ? phrase.replaceAll(" ", "\u00a0") : phrase;
// The same for each name in "Raina Douris & Stephen Kallao".
export const unbrokenNames = (names) =>
  String(names || "")
    .split(/( & |, )/)
    .map((part, i) => (i % 2 ? part : unbroken(part)))
    .join("");
