// The app's icon, in every coloring a listener can choose in Settings
// (components/AppIconPicker.jsx): WXPN's own logo (station-logo.js) across a
// record, in an LP's own proportions, that fills the icon with its whole
// label in view. The station's colorings are xpn.org's: its header's maroon, its oranges and
// gold, and the navy and teal of its member drive.
//
// Drawn here once, for the picker and for tools/app-icon.mjs, which writes
// the phones' own files. Run that after any change here.
import { LOGO_W, LOGO_XPN } from "./station-logo.js";

/** A square this wide; everything below is in its units. */
export const SIDE = 1024;

// `ground` shows above and beside the `vinyl`, which has its `groove`s and
// the light on it (`shine`). `rim` goes around the `label`; a rim of
// several colors has a ring for each, from the outside in, and is wider.
// The `logo` is white, and the ground half as bright on a dark home screen,
// unless it says otherwise.
//
// The ids are in the phones' files (AppIcon-<id>.icon, .Icon_<id>) and in
// what a listener has chosen: never rename one that has shipped.
export const APP_ICONS = [
  {
    id: "maroon",
    name: "Maroon",
    ground: "#d46b1b",
    vinyl: "#4e1518",
    groove: "#360c0f",
    shine: "#84392f",
    rim: "#f29d07",
    label: "#d46b1b",
  },
  {
    id: "teal",
    name: "Teal",
    ground: "#6fa3ab",
    vinyl: "#1b2036",
    groove: "#101424",
    shine: "#4a5a80",
    rim: "#ec6a50",
    label: "#f4a43a",
  },
  {
    id: "black",
    name: "Black",
    ground: "#d93e01",
    vinyl: "#161413",
    groove: "#050505",
    shine: "#4d4743",
    rim: "#f4a43a",
    label: "#d93e01",
  },
  {
    id: "orange",
    name: "Orange",
    ground: "#f4a43a",
    vinyl: "#b34e0d",
    groove: "#94400a",
    shine: "#cb6a25",
    nightGround: "#241003",
    rim: "#4e1518",
    label: "#f4a43a",
  },
  {
    id: "pride",
    name: "Pride",
    ground: "#8a35b5",
    vinyl: "#1a1626",
    groove: "#0d0a15",
    shine: "#4f4568",
    nightGround: "#6a2a8c",
    rim: ["#e5322d", "#f58220", "#ffd21f", "#1f9d4d", "#2a62d9", "#8a35b5"],
    label: "#ffffff",
  },
  {
    // The city flag's azure and golden yellow.
    id: "philly",
    name: "Philly",
    ground: "#f3c613",
    vinyl: "#0f4d90",
    groove: "#0a3a6e",
    shine: "#3a76b8",
    rim: "#f3c613",
    label: "#ffffff",
  },
  {
    // Midnight green, silver and black. Colors only: the team's name and
    // marks are its own.
    id: "birds",
    name: "Go Birds",
    ground: "#b4bcbf",
    vinyl: "#004c54",
    groove: "#00373d",
    shine: "#2d777f",
    rim: "#b4bcbf",
    label: "#0b0f10",
  },
  {
    // For WXPN's members (icon-choice.js): a gold record, bright enough that
    // the logo is dark on it.
    id: "gold",
    name: "Members",
    members: true,
    ground: "#6d1a1c",
    vinyl: "#dba733",
    groove: "#b88518",
    shine: "#f7dd94",
    rim: "#8f2420",
    label: "#4e1518",
    logo: "#2b1408",
  },
];
export const DEFAULT_ICON = APP_ICONS[0].id;
/** The logo's color. */
export const logoColor = (icon) => icon.logo ?? "#ffffff";
export const appIcon = (id) => APP_ICONS.find((icon) => icon.id === id) ?? APP_ICONS[0];

const mix = (from, to, share) =>
  `#${[1, 3, 5]
    .map((i) => [from, to].map((color) => parseInt(color.slice(i, i + 2), 16)))
    .map(([a, b]) => Math.round(a + (b - a) * share))
    .map((c) => c.toString(16).padStart(2, "0"))
    .join("")}`;
/** The same icon on an iPhone whose home screen is dark. */
export const atNight = (icon) => ({
  ...icon,
  ground: icon.nightGround ?? mix(icon.ground, "#000000", 0.5),
  ...Object.fromEntries(
    ["vinyl", "groove", "shine"].map((part) => [part, mix(icon[part], "#000000", 0.25)]),
  ),
});

// The record. Its label is a third as wide, as an LP's is, and all of it
// shows: cut off, it reads as a setting sun, not a record.
export const RECORD = { x: 512, y: 735, r: 600, hole: 18 };
/** The label's edge, and where its rim gives way to the middle. */
export const LABEL = { one: [196, 126], several: [204, 72] };
// The songs, [outside, inside], with plain vinyl between them, and how far
// apart and how wide their grooves are.
const SONGS = [
  [572, 492],
  [466, 366],
  [340, 240],
];
const GROOVE = { every: 20, width: 7 };
// Light falls across a record in two fans, one opposite the other, each
// brightest along its middle: how far it opens to each side, in degrees.
const LIGHT = { at: 35, opens: [23, 15, 7], outer: 582, inner: 226 };

const disc = (r) =>
  `M${RECORD.x - r} ${RECORD.y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
/** A ring, or with no `inner` a disc. */
const ring = (outer, inner) => disc(outer) + (inner ? disc(inner) : "");
const grooves = SONGS.flatMap(([outer, inner]) =>
  Array.from({ length: Math.floor((outer - inner) / GROOVE.every) + 1 }, (_, i) =>
    ring(outer - i * GROOVE.every, outer - i * GROOVE.every - GROOVE.width),
  ),
).join("");
const on = (r, degrees) => {
  const turn = (degrees * Math.PI) / 180;
  return `${(RECORD.x + r * Math.cos(turn)).toFixed(1)} ${(RECORD.y - r * Math.sin(turn)).toFixed(1)}`;
};
const fan = (from, to, { outer, inner } = LIGHT) =>
  `M${on(outer, from)}A${outer} ${outer} 0 0 0 ${on(outer, to)}L${on(inner, to)}A${inner} ${inner} 0 0 1 ${on(inner, from)}Z`;
const light = LIGHT.opens.map((by) =>
  [LIGHT.at, LIGHT.at + 180].map((at) => fan(at - by, at + by)).join(""),
);

/** The record's shapes, from the back: each a name, a path and a color. */
export const recordShapes = ({ vinyl, groove, shine, rim, label }) => {
  const rims = [rim].flat();
  const [outer, inner] = rims.length > 1 ? LABEL.several : LABEL.one;
  const wide = (outer - inner) / rims.length;
  return [
    { name: "vinyl", path: ring(RECORD.r), color: vinyl },
    ...light.map((path, i) => ({
      name: `light-${i + 1}`,
      path,
      color: mix(vinyl, shine, (i + 1) / light.length),
    })),
    { name: "grooves", path: grooves, color: groove },
    ...rims.map((color, i) => ({
      name: rims.length > 1 ? `rim-${i + 1}` : "rim",
      // A little under the next one, so no vinyl shows between them.
      path: ring(outer - i * wide, outer - (i + 1) * wide - 3),
      color,
    })),
    { name: "label", path: ring(inner, RECORD.hole), color: label },
  ];
};

// The logo: how wide, and how far down the middle of its small letters is.
// Each corner stays inside the circle Android promises to keep.
const LOGO = { width: 720, y: 350 };
const scale = LOGO.width / 194.6;
/** From the logo's units to the icon's. */
export const LOGO_AT = { scale, x: 512 - 98 * scale, y: LOGO.y - 21.5 * scale };
/** How strong the w is beside the other letters, as on xpn.org. */
export const W_ALPHA = 0.66;

const path = (d, fill, more = "") => `<path fill="${fill}" fill-rule="evenodd"${more} d="${d}"/>`;
export const logo = (color) =>
  `<g transform="translate(${LOGO_AT.x.toFixed(2)} ${LOGO_AT.y.toFixed(2)}) scale(${scale.toFixed(4)})">${path(LOGO_W, color, ` opacity="${W_ALPHA}"`)}${LOGO_XPN.map((d) => path(d, color)).join("")}</g>`;
export const record = (icon) =>
  recordShapes(icon)
    .map(({ path: d, color }) => path(d, color))
    .join("");

/** The icon as markup, `inside` in the logo's place, through `view`. */
export const iconSvg = (icon, { view = [0, 0, SIDE, SIDE], inside = logo(logoColor(icon)) } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(" ")}"><rect x="-1024" y="-1024" width="4096" height="4096" fill="${icon.ground}"/>${record(icon)}${inside}</svg>`;
