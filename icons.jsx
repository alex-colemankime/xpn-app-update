// The app's single icon set. Every icon draws in currentColor, so it follows
// the text color of whatever it sits in, in both themes. Each entry is
// [svg attributes, shapes]; stroke weights are kept per icon because the
// set mixes fine outline icons with heavier small marks (chevrons, close).

const outline = (strokeWidth, extra = {}) => ({
  fill: "none",
  stroke: "currentColor",
  strokeWidth,
  ...extra,
});
const rounded = { strokeLinecap: "round", strokeLinejoin: "round" };
const roundCaps = { strokeLinecap: "round" };
const solid = { fill: "currentColor" };

// The line of the app's own outlined glyphs: a heart, a ticket, a microphone.
const NAV_STROKE = 1.9;

const HEART =
  "M12.6 20.1a1 1 0 0 1-1.2 0C5.7 15.9 2.75 12.6 2.75 8.9c0-2.8 2.1-4.9 4.8-4.9 1.8 0 3.4.95 4.45 2.5C13.05 4.95 14.65 4 16.45 4c2.7 0 4.8 2.1 4.8 4.9 0 3.7-2.95 7-8.65 11.2z";
const CALENDAR = (
  <>
    <rect x="3" y="4" width="18" height="17" rx="2" />
    <path d="M8 2v4M16 2v4M3 9h18" />
  </>
);
const CRADLE = "M4.8 11.1a7.2 7.2 0 0 0 14.4 0M12 18.3v3M8.8 21.3h6.4";
const TICKET =
  "M4.7 5.1h14.6a2.2 2.2 0 0 1 2.2 2.2v2.15a2.7 2.7 0 0 0 0 5.1v2.15a2.2 2.2 0 0 1-2.2 2.2H4.7a2.2 2.2 0 0 1-2.2-2.2v-2.15a2.7 2.7 0 0 0 0-5.1V7.3a2.2 2.2 0 0 1 2.2-2.2z";

// The screens' glyphs (the tab bar and sidebar) are each a solid thing with its
// echo behind it: the same color, lighter. The one shown is in the station's
// orange and larger (styles/layout.css), so it is the same drawing.
const ECHO = 0.34;
const twoTone = (echo, front) => [
  { ...solid, fillRule: "evenodd" },
  <>
    <g className="icon-echo" opacity={ECHO}>
      {echo}
    </g>
    {front}
  </>,
];

const ICONS = {
  // Social platforms, for the station's accounts (links.js SOCIAL).
  instagram: [
    outline(1.8, rounded),
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="0.6" fill="currentColor" stroke="none" />
    </>,
  ],
  facebook: [
    solid,
    <path d="M13.5 21v-7.2h2.4l.4-2.8h-2.8V9.2c0-.8.2-1.4 1.4-1.4h1.5V5.3c-.3 0-1.1-.1-2.1-.1-2.1 0-3.6 1.3-3.6 3.7V11H8.3v2.8h2.4V21h2.8z" />,
  ],
  youtube: [
    solid,
    <path d="M21.6 7.2a2.5 2.5 0 00-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 002.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 001.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 001.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3L10 15z" />,
  ],
  back: [outline(2.5, roundCaps), <path d="M15 18l-6-6 6-6" />],
  // Skip keys for archive episodes: a circling arrow with the seconds inside.
  back15: [
    outline(1.7, rounded),
    <>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
      <path d="M4.2 3.6v3.6h3.6" />
      <text
        x="12.4"
        y="15.3"
        fill="currentColor"
        stroke="none"
        fontSize="7.6"
        fontWeight="700"
        textAnchor="middle"
        fontFamily="inherit"
      >
        15
      </text>
    </>,
  ],
  ahead30: [
    outline(1.7, rounded),
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.8 3.6v3.6h-3.6" />
      <text
        x="11.6"
        y="15.3"
        fill="currentColor"
        stroke="none"
        fontSize="7.6"
        fontWeight="700"
        textAnchor="middle"
        fontFamily="inherit"
      >
        30
      </text>
    </>,
  ],
  cast: [
    outline(1.8, roundCaps),
    <>
      <path d="M2 16.1A5 5 0 015.9 20M2 12.05A9 9 0 019.95 20M2 8V6a2 2 0 012-2h16a2 2 0 012 2v12a2 2 0 01-2 2h-6" />
      <line x1="2" y1="20" x2="2.01" y2="20" strokeWidth="3" />
    </>,
  ],
  airplay: [
    outline(1.8, rounded),
    <>
      <path d="M5 17H4a2 2 0 01-2-2V5a2 2 0 012-2h16a2 2 0 012 2v10a2 2 0 01-2 2h-1" />
      <path d="M12 15l5 6H7z" />
    </>,
  ],
  bell: [
    outline(1.7, rounded),
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" />,
  ],
  check: [outline(2, rounded), <path d="m5 12 4.5 4.5L19 7" />],
  chev: [outline(2.5, roundCaps), <path d="M9 18l6-6-6-6" />],
  chevD: [outline(2, roundCaps), <path d="M6 9l6 6 6-6" />],
  clock: [
    outline(1.7, rounded),
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>,
  ],
  close: [outline(2, roundCaps), <path d="M6 6l12 12M18 6 6 18" />],
  // A record, playing.
  tabListen: twoTone(
    <circle cx="12" cy="12" r="10" />,
    <path d="M12 6.1a5.9 5.9 0 1 0 0 11.8 5.9 5.9 0 0 0 0-11.8zM10 9.3v5.4a.5.5 0 0 0 .76.43l4.4-2.7a.5.5 0 0 0 0-.86l-4.4-2.7a.5.5 0 0 0-.76.43z" />,
  ),
  // A show's cover with its sound on it, and another behind.
  tabShows: twoTone(
    <path d="M8.6 2h10.2A3.2 3.2 0 0 1 22 5.2v10.2a3.2 3.2 0 0 1-2.2 3V8.4a4.2 4.2 0 0 0-4.2-4.2H5.6A3.2 3.2 0 0 1 8.6 2z" />,
    <path d="M5.2 5.8h10.2A3.2 3.2 0 0 1 18.6 9v10.2a3.2 3.2 0 0 1-3.2 3.2H5.2A3.2 3.2 0 0 1 2 19.2V9a3.2 3.2 0 0 1 3.2-3.2zM5.5 12.7v2.8a.95.95 0 0 0 1.9 0v-2.8a.95.95 0 0 0-1.9 0zM9.350 10.2v7.8a.95.95 0 0 0 1.9 0v-7.8a.95.95 0 0 0-1.9 0zM13.2 11.9v4.4a.95.95 0 0 0 1.9 0v-4.4a.95.95 0 0 0-1.9 0z" />,
  ),
  // A record coming out of its sleeve.
  tabDiscover: twoTone(
    <path d="M15.6 5a7 7 0 0 1 0 14v-5.4a1.6 1.6 0 0 0 0-3.2z" />,
    <path d="M2.8 5h9.6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H2.8a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM7.6 9.1a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z" />,
  ),
  // A screen, when Videos has a tab of its own.
  tabVideos: twoTone(
    <rect x="1.6" y="4.1" width="20.8" height="15.8" rx="3.9" />,
    <path d="M9.2 8.7v6.6a.9.9 0 0 0 1.36.77l5.5-3.3a.9.9 0 0 0 0-1.54l-5.5-3.3a.9.9 0 0 0-1.36.77z" />,
  ),
  // A pair of tickets.
  tabConcerts: twoTone(
    <rect x="2.5" y="4.2" width="19" height="12" rx="2.2" transform="rotate(14 12 12)" />,
    <path
      d="M4 8.2h16a2 2 0 0 1 2 2v1.6a2.3 2.3 0 0 0 0 4.5v1.5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-1.5a2.3 2.3 0 0 0 0-4.5v-1.6a2 2 0 0 1 2-2zM15 9.9a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8zM15 13.1a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8zM15 16.3a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8z"
      transform="rotate(-9 12 12)"
    />,
  ),
  // Two hearts.
  tabFavorites: twoTone(
    <path d={HEART} transform="translate(5.2 -.4) scale(.8) rotate(12 12 12)" />,
    <path d={HEART} transform="translate(-2 3.2) scale(.92)" />,
  ),
  // A studio microphone.
  navShows: [
    outline(NAV_STROKE, rounded),
    <>
      <rect x="8.2" y="2.6" width="7.6" height="11.8" rx="3.8" />
      <path d={CRADLE} />
    </>,
  ],
  heart: [outline(NAV_STROKE), <path d={HEART} />],
  mail: [
    outline(1.7, rounded),
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
    </>,
  ],
  // Saved, and Favorites while it is shown: filled out to the outline's
  // outer edge (its stroke drawn in the fill's color), so a heart keeps its
  // size as it is saved or chosen.
  heartF: [{ ...outline(NAV_STROKE), fill: "currentColor" }, <path d={HEART} />],
  // Filter: three lines, each shorter, as a funnel.
  filter: [outline(2, roundCaps), <path d="M4 7h16M7 12h10M10 17h4" />],
  // The services' own marks (Simple Icons), in one color and never redrawn:
  // Spotify allows black or white, no smaller than 21px.
  spotify: [
    solid,
    <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />,
  ],
  appleMusic: [
    { ...solid, fillRule: "evenodd" },
    <path d="M23.994 6.124a9.23 9.23 0 00-.24-2.19c-.317-1.31-1.062-2.31-2.18-3.043a5.022 5.022 0 00-1.877-.726 10.496 10.496 0 00-1.564-.15c-.04-.003-.083-.01-.124-.013H5.986c-.152.01-.303.017-.455.026-.747.043-1.49.123-2.193.4-1.336.53-2.3 1.452-2.865 2.78-.192.448-.292.925-.363 1.408-.056.392-.088.785-.1 1.18 0 .032-.007.062-.01.093v12.223c.01.14.017.283.027.424.05.815.154 1.624.497 2.373.65 1.42 1.738 2.353 3.234 2.801.42.127.856.187 1.293.228.555.053 1.11.06 1.667.06h11.03a12.5 12.5 0 001.57-.1c.822-.106 1.596-.35 2.295-.81a5.046 5.046 0 001.88-2.207c.186-.42.293-.87.37-1.324.113-.675.138-1.358.137-2.04-.002-3.8 0-7.595-.003-11.393zm-6.423 3.99v5.712c0 .417-.058.827-.244 1.206-.29.59-.76.962-1.388 1.14-.35.1-.706.157-1.07.173-.95.045-1.773-.6-1.943-1.536a1.88 1.88 0 011.038-2.022c.323-.16.67-.25 1.018-.324.378-.082.758-.153 1.134-.24.274-.063.457-.23.51-.516a.904.904 0 00.02-.193c0-1.815 0-3.63-.002-5.443a.725.725 0 00-.026-.185c-.04-.15-.15-.243-.304-.234-.16.01-.318.035-.475.066-.76.15-1.52.303-2.28.456l-2.325.47-1.374.278c-.016.003-.032.01-.048.013-.277.077-.377.203-.39.49-.002.042 0 .086 0 .13-.002 2.602 0 5.204-.003 7.805 0 .42-.047.836-.215 1.227-.278.64-.77 1.04-1.434 1.233-.35.1-.71.16-1.075.172-.96.036-1.755-.6-1.92-1.544-.14-.812.23-1.685 1.154-2.075.357-.15.73-.232 1.108-.31.287-.06.575-.116.86-.177.383-.083.583-.323.6-.714v-.15c0-2.96 0-5.922.002-8.882 0-.123.013-.25.042-.37.07-.285.273-.448.546-.518.255-.066.515-.112.774-.165.733-.15 1.466-.296 2.2-.444l2.27-.46c.67-.134 1.34-.27 2.01-.403.22-.043.442-.088.663-.106.31-.025.523.17.554.482.008.073.012.148.012.223.002 1.91.002 3.822 0 5.732z" />,
  ],
  // Opens elsewhere (another app, the web): an arrow out of the corner.
  out: [outline(1.8, rounded), <path d="M7 17L17 7M9 7h8v8" />],
  more: [
    solid,
    <>
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </>,
  ],
  moon: [
    outline(1.8, rounded),
    <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2z" />,
  ],
  music: [
    outline(1.7, rounded),
    <>
      <path d="M9 18V5l12-2v13M9 8l12-2" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </>,
  ],
  calendar: [outline(1.8, rounded), CALENDAR],
  calendarAdd: [
    outline(1.8, rounded),
    <>
      {CALENDAR}
      <path d="M12 12.5v5M9.5 15h5" />
    </>,
  ],
  // A ticket, and the line it tears along.
  navConcerts: [
    outline(NAV_STROKE, rounded),
    <>
      <path d={TICKET} />
      <path d="M14.7 8.9v.01M14.7 12v.01M14.7 15.1v.01" />
    </>,
  ],
  video: [
    outline(NAV_STROKE, rounded),
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="3" />
      <path d="M10 9.3v5.4l4.6-2.7z" fill="currentColor" />
    </>,
  ],
  // A page with its picture and its lines.
  navStories: [
    outline(NAV_STROKE, rounded),
    <>
      <rect x="4.2" y="2.9" width="15.6" height="18.2" rx="3" />
      <rect x="7.6" y="6.4" width="8.8" height="5" rx="1" fill="currentColor" stroke="none" />
      <path d="M8.1 14.4h7.8M8.1 17.4h4.6" />
    </>,
  ],
  // On the air: waves from a mast.
  onAir: [
    outline(NAV_STROKE, roundCaps),
    <>
      <circle cx="12" cy="12" r="2.5" fill="currentColor" />
      <path d="M16.24 7.76a6 6 0 010 8.49M7.76 16.24a6 6 0 010-8.49" />
      <path d="M19.07 4.93a10 10 0 010 14.14M4.93 19.07a10 10 0 010-14.14" />
    </>,
  ],
  pause: [
    solid,
    <>
      <rect x="6.5" y="5" width="4.2" height="14" rx="2.1" />
      <rect x="13.3" y="5" width="4.2" height="14" rx="2.1" />
    </>,
  ],
  // A softly rounded triangle whose weight sits on the center, so it needs
  // no nudging to look centered in a round key.
  play: [
    solid,
    <path d="M8 6.2c0-1.13 1.23-1.83 2.2-1.25l9.4 5.8c.92.57.92 1.92 0 2.5l-9.4 5.8C9.23 19.63 8 18.93 8 17.8V6.2z" />,
  ],
  plus: [outline(2, rounded), <path d="M12 5v14M5 12h14" />],
  star: [
    solid,
    <path d="M12 2.8l2.75 5.6 6.15.9-4.45 4.35 1.05 6.13L12 16.9l-5.5 2.88 1.05-6.13L3.1 9.3l6.15-.9z" />,
  ],
  search: [
    outline(2, roundCaps),
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.35-4.35" />
    </>,
  ],
  settings: [
    outline(1.7, rounded),
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>,
  ],
  shareAlt: [
    outline(1.8, roundCaps),
    <>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" />
    </>,
  ],
  // Where it plays: a phone, a speaker, a TV; and the first two as one, for the
  // key that chooses.
  phone: [
    outline(1.8, rounded),
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.6" />
      <path d="M11 18.2h2" />
    </>,
  ],
  speaker: [
    outline(1.8, rounded),
    <>
      <rect x="5.5" y="2.5" width="13" height="19" rx="2.6" />
      <circle cx="12" cy="14.6" r="3.4" />
      <path d="M12 6.7h.01" strokeWidth="2.4" />
    </>,
  ],
  tv: [
    outline(1.8, rounded),
    <>
      <rect x="2.5" y="4.5" width="19" height="12.5" rx="2.4" />
      <path d="M8.5 20.5h7" />
    </>,
  ],
  output: [
    outline(1.8, rounded),
    <>
      <path d="M8.2 18.5H4.6a2.1 2.1 0 01-2.1-2.1V6.1A2.1 2.1 0 014.6 4h8.2" />
      <rect x="12" y="7.5" width="9.5" height="13" rx="2.1" />
      <circle cx="16.75" cy="15.7" r="2.1" />
      <path d="M16.75 11h.01" strokeWidth="2.2" />
    </>,
  ],
  list: [outline(2, roundCaps), <path d="M4 6.5h16M4 12h16M4 17.5h10" />],
  volume: [
    outline(1.7, rounded),
    <path d="m11 5-6 4H2v6h3l6 4zM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14" />,
  ],
};

export function Icon({ name, size = 20 }) {
  const icon = ICONS[name];
  if (!icon) {
    // A typo should be loud while developing, not a silently wrong glyph.
    if (import.meta.env?.DEV) console.warn(`Unknown icon "${name}"`);
    return null;
  }
  const [attrs, shapes] = icon;
  return (
    <span className="icon" aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 24 24" {...attrs}>
        {shapes}
      </svg>
    </span>
  );
}
