import { createContext, Fragment, useContext, useId, useState } from "react";
import { Art, Icon } from "../ui.jsx";
import { Disc } from "./RecordKey.jsx";
import { useEpisodeState } from "./Archive.jsx";
import { toggleEpisode } from "../episode-player.js";
import { useVideoInPlace } from "../hooks/useWatching.js";
import { webUrl } from "../text.js";
import { lengthLabel } from "../time.js";
import { youTubeEmbed } from "../updates.js";
import {
  youTubePlaylistEmbed,
  youTubePlaylistId,
  youTubePlaylistUrl,
  youTubeStartSeconds,
  youTubeVideoQueue,
  youTubeVideoId,
  youTubeWatchUrl,
} from "../youtube-player.js";

// A story's words, drawn from the parts a story is made of: paragraphs,
// headings, lists, quotes, links, photos, videos and the station's own
// recordings. The writer's HTML is only read, as a document that never runs
// or loads anything, and none of it reaches the page as it is: each part
// known here becomes the app's own, an unknown one just passes on what is
// inside it, and scripts and controls are left out.

const LEFT_OUT =
  "script, style, svg, button, input, select, textarea, nav, noscript, template, " +
  ".wxpn-album-action"; // "Read and watch", on a row that opens
const INLINE = { EM: "em", I: "em", STRONG: "strong", B: "strong", U: "u", S: "s" };
Object.assign(INLINE, { CITE: "cite", SUP: "sup", SUB: "sub" });
// What stands on its own, rather than in a line of words.
const BLOCK =
  "article, aside, audio, blockquote, details, div, figcaption, figure, h1, h2, h3, h4, h5, h6, " +
  "hr, iframe, img, li, lite-youtube, ol, p, section, summary, table, td, tr, ul";

const isElement = (node) => node.nodeType === Node.ELEMENT_NODE;
const isBlock = (node) => isElement(node) && (node.matches(BLOCK) || node.querySelector(BLOCK));
const hasWords = (node) => Boolean(node?.textContent.trim());
// More than a note in the site's code, or a way around its page ("Back to top").
const says = (node) =>
  hasWords(node) &&
  node.nodeType !== Node.COMMENT_NODE &&
  !(isElement(node) && node.matches('a[href^="#"]'));

// WordPress turns a quote mark the wrong way after a thin space or a dash.
const quoted = (text) => text.replace(/\u200a”/g, "“").replace(/—”(?=\w)/g, "—“");

// Words in a line, with their emphasis and links.
function line(nodes) {
  return Array.from(nodes, (node, key) => {
    if (node.nodeType === Node.TEXT_NODE) return quoted(node.data);
    if (!isElement(node)) return null;
    if (node.tagName === "BR") return <br key={key} />;
    const inside = line(node.childNodes);
    const Tag = INLINE[node.tagName];
    if (Tag) return <Tag key={key}>{inside}</Tag>;
    const href = node.tagName === "A" && webUrl(node.getAttribute("href"), { http: true });
    if (!href || !hasWords(node)) return <Fragment key={key}>{inside}</Fragment>;
    return (
      <a key={key} href={href} target="_blank" rel="noreferrer">
        {inside}
      </a>
    );
  });
}

// What is inside an element, one part under another. Words that stand loose
// between its parts are a paragraph of their own.
function parts(element, skip) {
  const found = [];
  let loose = [];
  const paragraph = () => {
    if (loose.some(says)) found.push(<p>{line(loose)}</p>);
    loose = [];
  };
  for (const node of element.childNodes) {
    if (!isBlock(node)) loose.push(node);
    else {
      paragraph();
      found.push(...part(node, skip));
    }
  }
  paragraph();
  return found;
}

function part(element, skip) {
  const inside = () => parts(element, skip);
  const words = (Tag, props) =>
    hasWords(element) ? [<Tag {...props}>{line(element.childNodes)}</Tag>] : [];
  const { dataset } = element;

  // The station's own players, a post's from Instagram, a video the site's
  // page builder draws by script, and tabs: each part under its name.
  if (element.matches(".track-element"))
    return recording({ id: dataset.guid, title: element.textContent.trim() });
  // The address in this one is refused everywhere: xpn.org asks for the
  // recording by its number, and so does the player here (archive.js).
  if (element.matches(".wxpn-sg-audio-block")) {
    const keys = Array.from(element.querySelectorAll("[data-sg-item-id]"), (key) => key.dataset);
    const found = new Map(keys.map(({ sgItemId, title }) => [sgItemId, title]));
    return Array.from(found, ([id, title]) => recording({ id, title })).flat();
  }
  if (element.matches(".instagram-media"))
    return player(dataset.instgrmPermalink, "See the post", "Instagram");
  const built = /"youtube_url"\s*:\s*"([^"]+)"/.exec(dataset.settings)?.[1];
  if (built) return player(built.replaceAll("\\/", "/"));
  if (element.matches("lite-youtube")) {
    const id = element.getAttribute("videoid");
    return player(youTubeWatchUrl(id), element.getAttribute("playlabel") || "");
  }
  // Gutenberg can leave an oEmbed URL rather than an iframe. Only turn a
  // known embed wrapper containing a YouTube video URL into a player, never
  // arbitrary editorial links in a paragraph. An existing iframe is handled
  // by the normal path below, avoiding a duplicate player.
  if (
    element.matches(".wp-block-embed-youtube, .is-provider-youtube, .wp-block-embed__wrapper") &&
    !element.querySelector("iframe, lite-youtube")
  ) {
    const wrapper = element.matches(".wp-block-embed__wrapper")
      ? element
      : element.querySelector(".wp-block-embed__wrapper");
    if (wrapper) {
      const address =
        wrapper.querySelector("a[href]")?.getAttribute("href") || wrapper.textContent.trim();
      if (youTubeVideoId(address) || youTubePlaylistId(address)) {
        if (wrapper !== element) return inside();
        return player(address);
      }
    } else if (!element.querySelector("figcaption")) {
      const address =
        element.querySelector("a[href]")?.getAttribute("href") || element.textContent.trim();
      if (youTubeVideoId(address) || youTubePlaylistId(address)) return player(address);
    }
  }
  if (element.tagName === "P" && !element.querySelector("iframe, img, lite-youtube")) {
    const address = element.textContent.trim();
    if ((youTubeVideoId(address) || youTubePlaylistId(address)) && !/\s/.test(address))
      return player(address);
  }
  if (element.matches(".kt-tabs-wrap")) {
    const names = element.querySelectorAll(".kt-title-text");
    return Array.from(element.querySelectorAll(".wp-block-kadence-tab"), (tab, i) => [
      <h3>{names[i]?.textContent}</h3>,
      ...parts(tab, skip),
    ]).flat();
  }

  switch (element.tagName) {
    case "IMG":
      return photo(element);
    case "IFRAME": {
      // WordPress/Elementor lazy loading sometimes leaves src empty or a
      // placeholder while the real embed is in a data attribute.
      const addresses = ["src", "data-src", "data-lazy-src", "data-original", "data-litespeed-src"]
        .map((key) => webUrl(element.getAttribute(key)))
        .filter(Boolean);
      const src =
        addresses.find((url) => youTubeVideoId(url) || youTubePlaylistId(url)) || addresses[0];
      return !src || (skip && src.startsWith(skip)) ? [] : player(src, element.title, "", element);
    }
    case "AUDIO": {
      // WordPress's older player has its address in a <source>, with a number
      // on the end ("?_=1") that says only where on the page it is.
      const from = element.hasAttribute("src") ? element : element.querySelector("source");
      const src = from?.getAttribute("src")?.replace(/\?_=\d+$/, "");
      // Only an https address plays; an old http:// one or a relative path
      // would give a Listen key that looks it up as an archive id and fails.
      const audio = webUrl(src);
      return audio ? recording({ id: src, audio }) : [];
    }
    case "HR":
      return [<hr />];
    // A gallery is a figure, or a list, of photos.
    case "FIGURE": {
      const [picture, another] = element.querySelectorAll("img, iframe, lite-youtube");
      return picture?.tagName === "IMG" && !another
        ? photo(picture, element.querySelector("figcaption, .kadence-blocks-gallery-item__caption"))
        : inside();
    }
    case "UL":
    case "OL": {
      if (element.querySelector("img, iframe, lite-youtube")) return inside();
      const Tag = element.tagName.toLowerCase();
      const items = Array.from(element.children).filter(hasWords);
      return [
        <Tag start={Number(element.getAttribute("start")) || undefined}>
          {items.map((item, i) => (
            <li key={i}>{keyed(parts(item, skip))}</li>
          ))}
        </Tag>,
      ];
    }
    case "BLOCKQUOTE":
      return hasWords(element) ? [<blockquote>{keyed(inside())}</blockquote>] : inside();
    case "DETAILS": {
      const summary =
        element.querySelector("summary") || element.ownerDocument.createElement("summary");
      summary.remove();
      for (const child of summary.querySelectorAll("*")) {
        // Parts can stand side by side with no space between ("20. Tori
        // Amos", the album): the site's styles set them apart.
        child.after(" ");
        if (child.tagName === "IMG") child.remove();
      }
      return [
        <StoryDisclosure>
          <summary>
            <div>{keyed(parts(summary, skip))}</div>
          </summary>
          {keyed(inside())}
        </StoryDisclosure>,
      ];
    }
    case "FIGCAPTION":
      return words("p", { className: "story-note" });
    case "H1":
    case "H2":
    case "H3":
      return element.querySelector("img, iframe, lite-youtube") ? inside() : words("h3");
    case "H4":
    case "H5":
    case "H6":
      return element.querySelector("img, iframe, lite-youtube") ? inside() : words("h4");
    default:
      return inside();
  }
}

const keyed = (nodes) => nodes.map((node, i) => <Fragment key={i}>{node}</Fragment>);

// ---- Photos ----------------------------------------------------------------

function photo(img, caption) {
  const src = webUrl(img.getAttribute("src"));
  if (!src) return [];
  // Its shape, so the words under it hold still as it loads. Where the site
  // doesn't say, the file's name does ("…-683x1024.jpg").
  const [, width, height] = /-(\d+)x(\d+)\.\w+$/.exec(src) || [
    "",
    img.getAttribute("width"),
    img.getAttribute("height"),
  ];
  return [
    <Photo
      src={src}
      srcSet={img.getAttribute("srcset") || undefined}
      width={Number(width) || undefined}
      height={Number(height) || undefined}
      alt={img.alt}
      caption={hasWords(caption) && line(caption.childNodes)}
    />,
  ];
}

// Photos run edge to edge; one smaller than a phone is wide (a book's cover)
// stays with the words.
const PHONE = 360;
function Photo({ caption, alt, ...img }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <figure className={img.width < PHONE ? "story-small" : undefined}>
      <img
        {...img}
        alt={alt}
        sizes="(min-width: 640px) 640px, 100vw"
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

// Photos in a row, a gallery's, share one line that scrolls sideways.
function withGalleries(nodes) {
  const rows = [];
  for (const node of nodes) {
    const photos = node.type === Photo && rows.at(-1);
    if (Array.isArray(photos)) photos.push(node);
    else rows.push(node.type === Photo ? [node] : node);
  }
  return rows.flatMap((row) =>
    row.length > 1 ? (
      <div className="story-photos" role="group" aria-label={`${row.length} photos`} tabIndex={0}>
        {keyed(row)}
      </div>
    ) : (
      row
    ),
  );
}

// ---- Things that play ------------------------------------------------------

// The story on the page: { id, title, playing, play } (useVideoInPlace).
const Reading = createContext(null);
function StoryDisclosure({ children }) {
  const { stop } = useContext(Reading);
  return (
    <details
      onToggle={(event) => {
        if (event.target !== event.currentTarget || event.currentTarget.open) return;
        for (const video of event.currentTarget.querySelectorAll("[data-video-instance]"))
          stop(video.dataset.videoInstance);
      }}
    >
      {children}
    </details>
  );
}

// A YouTube video plays where it stands. A player that can't run in the app
// is a way to it, by the name of what it plays where the site gives one.
const SERVICES = [
  ["npr.org", "npr.org"],
  ["spotify.com", "Spotify"],
  ["bandcamp.com", "Bandcamp"],
  ["soundcloud.com", "SoundCloud"],
  ["youtube.com", "YouTube"],
  ["vimeo.com", "Vimeo"],
];
function player(address, title = "", service = "", frame = null) {
  const src = webUrl(address);
  if (!src) return [];
  const list = youTubePlaylistId(src);
  const video = !list && youTubeVideoId(src);
  const name = title.replace(/^(YouTube video player|Spotify Embed: |Bandcamp player: )/, "");
  // A channel's live stream ("live_stream?channel=") has no video id to
  // play in place: it gets a link to YouTube instead.
  if (list) return [<Video id={list} name={name} playlist />];
  if (video)
    return [
      <Video
        id={video}
        name={name}
        start={youTubeStartSeconds(src)}
        queue={youTubeVideoQueue(src)}
      />,
    ];
  const { hostname } = new URL(src);
  const at = service || SERVICES.find(([host]) => hostname.endsWith(host))?.[1] || hostname;
  // Bandcamp puts a link of its own inside its player.
  const own = /<a href="([^"]+)"[^>]*>([^<]+)</.exec(frame?.textContent);
  const page = webUrl(own?.[1]);
  return [
    <StoryLink
      href={page || src.replace("spotify.com/embed/", "spotify.com/")}
      title={own?.[2] || name || "Listen"}
      at={at}
    />,
  ];
}

// The way to something on another site: "Hear the episode on npr.org".
export function StoryLink({ href, title, at }) {
  return (
    <p className="story-link">
      <a href={href} target="_blank" rel="noreferrer">
        {title} on {at}
      </a>
    </p>
  );
}

function Video({ id, name, start, playlist = false, queue = {} }) {
  const { playing, play } = useContext(Reading);
  const instance = useId();
  const label = playlist ? "Play playlist" : "Play video";
  return (
    <figure className="story-video" data-video-instance={instance}>
      {playing === instance ? (
        <iframe
          src={
            playlist ? youTubePlaylistEmbed(id) : youTubeEmbed(youTubeWatchUrl(id, start, queue))
          }
          title={name || "Video"}
          allow="autoplay *; encrypted-media *; picture-in-picture *; fullscreen *"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        />
      ) : (
        <button
          onClick={() => play(id, instance, start, playlist, queue)}
          aria-label={name ? `${label}: ${name}` : label}
        >
          <Art
            src={playlist ? undefined : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
            loading="lazy"
          />
          <span className="story-key" aria-hidden="true">
            <Icon name="play" size={26} />
          </span>
        </button>
      )}
      <figcaption className="story-video-caption">
        {name && <span>{name}</span>}
        <a
          href={playlist ? youTubePlaylistUrl(id) : youTubeWatchUrl(id, start, queue)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open in YouTube
        </a>
      </figcaption>
    </figure>
  );
}

// The station's own recording in a story (a whole Free at Noon, an
// interview), by its id in the archive or its address.
const recording = (item) => (item.id ? [<Recording {...item} />] : []);
function Recording({ title, ...audio }) {
  const story = useContext(Reading);
  return (
    <Hear
      episode={{ ...audio, title: title || story.title, story: story.id }}
      title={title || "Listen"}
    />
  );
}

// Something to hear, in the app's player.
export function Hear({ episode, title }) {
  const { playing, busy } = useEpisodeState(episode);
  const on = playing || busy;
  return (
    <button className="story-hear" onClick={() => toggleEpisode(episode)}>
      <Disc playing={playing} busy={busy} />
      <span>
        <span className="sr-only">{on ? "Pause: " : "Play: "}</span>
        <b>{title}</b>
        {episode.duration > 0 && <small>{lengthLabel(episode.duration)}</small>}
      </span>
    </button>
  );
}

// `skip`: a player already on the page over the words (StoryPage.jsx).
export function StoryBody({ story, skip }) {
  const video = useVideoInPlace();
  return (
    <Reading value={{ id: story.id, title: story.title, ...video }}>
      <Words html={story.words} skip={skip} />
    </Reading>
  );
}
function Words({ html, skip }) {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  for (const node of body.querySelectorAll(LEFT_OUT))
    // The station's recordings are known by their play keys.
    if (!node.closest(".wxpn-sg-audio-block")) node.remove();
  return <div className="story-words">{keyed(withGalleries(parts(body, skip)))}</div>;
}
