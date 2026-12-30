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

// The five screens' glyphs (the tab bar and sidebar) share one stroke. Each
// has a filled twin for the screen that is shown, as the platforms' own tab
// bars do; a twin covers the same outline, so choosing a tab fills its glyph
// without moving or resizing it.
const NAV_STROKE = 1.9;

const HEART =
  "M12.6 20.1a1 1 0 0 1-1.2 0C5.7 15.9 2.75 12.6 2.75 8.9c0-2.8 2.1-4.9 4.8-4.9 1.8 0 3.4.95 4.45 2.5C13.05 4.95 14.65 4 16.45 4c2.7 0 4.8 2.1 4.8 4.9 0 3.7-2.95 7-8.65 11.2z";
const CALENDAR = (
  <>
    <rect x="3" y="4" width="18" height="17" rx="2" />
    <path d="M8 2v4M16 2v4M3 9h18" />
  </>
);
const AERIAL = "M6.4 8 17.2 3.1";
const CRADLE = "M4.8 11.1a7.2 7.2 0 0 0 14.4 0M12 18.3v3M8.8 21.3h6.4";
const TICKET =
  "M4.7 5.1h14.6a2.2 2.2 0 0 1 2.2 2.2v2.15a2.7 2.7 0 0 0 0 5.1v2.15a2.2 2.2 0 0 1-2.2 2.2H4.7a2.2 2.2 0 0 1-2.2-2.2v-2.15a2.7 2.7 0 0 0 0-5.1V7.3a2.2 2.2 0 0 1 2.2-2.2z";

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
  // A studio microphone.
  navShows: [
    outline(NAV_STROKE, rounded),
    <>
      <rect x="8.2" y="2.6" width="7.6" height="11.8" rx="3.8" />
      <path d={CRADLE} />
    </>,
  ],
  navShowsF: [
    outline(NAV_STROKE, rounded),
    <>
      <rect x="8.2" y="2.6" width="7.6" height="11.8" rx="3.8" fill="currentColor" />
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
  navConcertsF: [
    outline(NAV_STROKE, rounded),
    <>
      <path d={TICKET} />
      <path
        d={`${TICKET}M14.7 7.85a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1zM14.7 10.95a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1zM14.7 14.05a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1z`}
        fill="currentColor"
        fillRule="evenodd"
        stroke="none"
      />
    </>,
  ],
  video: [
    outline(NAV_STROKE, rounded),
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="3" />
      <path d="M10 9.3v5.4l4.6-2.7z" fill="currentColor" />
    </>,
  ],
  // Chosen: the screen filled out to the outline's outer edge, the play mark
  // cut out of it at the size it is drawn above.
  videoF: [
    { ...solid, fillRule: "evenodd" },
    <path d="M5.5 4.125h13a3.875 3.875 0 0 1 3.875 3.875v8a3.875 3.875 0 0 1-3.875 3.875h-13A3.875 3.875 0 0 1 1.625 16V8A3.875 3.875 0 0 1 5.5 4.125zM9.125 9.3v5.4a.875.875 0 0 0 1.318.755l4.6-2.7a.875.875 0 0 0 0-1.51l-4.6-2.7A.875.875 0 0 0 9.125 9.3z" />,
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
  // A compass, its needle to the northeast.
  navDiscover: [
    outline(NAV_STROKE, rounded),
    <>
      <circle cx="12" cy="12" r="9.2" />
      <path d="M15.9 8.1l-2.3 5.5-5.5 2.3 2.3-5.5z" fill="currentColor" strokeWidth="1" />
    </>,
  ],
  // Chosen: the disc filled out to the outline's outer edge, the needle cut out
  // of it.
  navDiscoverF: [
    { ...solid, fillRule: "evenodd" },
    <path d="M12 1.85a10.15 10.15 0 1 0 0 20.3 10.15 10.15 0 0 0 0-20.3zM16.6 7.4l-2.75 6.45L7.4 16.6l2.75-6.45z" />,
  ],
  // A radio, its aerial out.
  navListen: [
    outline(NAV_STROKE, rounded),
    <>
      <path d={AERIAL} />
      <rect x="2.6" y="8" width="18.8" height="12.5" rx="3" />
      <circle cx="8.5" cy="14.25" r="2.6" />
      <path d="M15.1 12.2h2.6M15.1 16.3h2.6" />
    </>,
  ],
  // Chosen: the case filled out to the outline's outer edge, the speaker and
  // the dials cut out of it.
  navListenF: [
    outline(NAV_STROKE, rounded),
    <>
      <path d={AERIAL} />
      <path
        d="M5.6 7.05h12.8a3.95 3.95 0 0 1 3.95 3.95v6.5a3.95 3.95 0 0 1-3.95 3.95H5.6a3.95 3.95 0 0 1-3.95-3.95V11a3.95 3.95 0 0 1 3.95-3.95zM8.5 11.1a3.15 3.15 0 1 0 0 6.3 3.15 3.15 0 0 0 0-6.3zM15.1 11.25a.95.95 0 0 0 0 1.9h2.6a.95.95 0 0 0 0-1.9zM15.1 15.35a.95.95 0 0 0 0 1.9h2.6a.95.95 0 0 0 0-1.9z"
        fill="currentColor"
        fillRule="evenodd"
        stroke="none"
      />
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
