// Where the face is in each host photo on xpn.org: its middle across and
// down, and its height, in percent of the photo. By file name, since a new
// photo comes with a new one.
export const FACES = {
  "Rahman_Portrait-scaled.jpg": [54, 36, 18],
  "Amber_Miller-scaled.jpg": [53, 36, 15],
  "Bob_Portrait-scaled.jpg": [46, 34, 13],
  "BAT.jpg": [35, 40, 28],
  "DSC1063.jpg": [51, 36, 15],
  "Chuck_Portrait-scaled.jpg": [49, 37, 18],
  "Chuck2_Portrait-scaled.jpg": [51, 27, 17],
  "Dan_Portrait-scaled-e1792759321407.jpg": [49, 43, 38],
  "David_Dye_credit_Joe_del_Tufo.jpg": [33, 26, 16],
  "Debra-D-_-photo-by-JV.jpeg": [30, 28, 27],
  "Eric_Portrait-scaled.jpg": [50, 37, 21],
  "Jim_Portrait2-scaled.jpg": [50, 32, 12],
  "IMG_1496-scaled-1.jpg": [53, 50, 51],
  "John_Diliberto_credit_Joe_del_Tufo.jpg": [27, 17, 16],
  "John_Morrison_credit_Joe_del_Tufo_.jpg": [23, 23, 13],
  "Keith_Kelleher_credit_Joe_del_Tufo.jpg": [25, 23, 13],
  "Kristen_Portrait-scaled.jpg": [40, 40, 18],
  "DSC1315.jpg": [52, 36, 12],
  "Raina_Portrait-scaled.jpg": [52, 35, 16],
  "RoberDrake_Headshot-scaled.jpeg": [49, 40, 34],
  "Kallao_Portrait2-scaled.jpg": [56, 36, 11],
  "Wendy_Portrait-copy-scaled.jpg": [59, 34, 13],
};

// The square of a photo, in pixels, that shows its face at the same size as
// everyone's: a third of the square high and a little above its middle.
// Never past the photo's edges.
export function faceSquare({ width, height }, [x, y, tall]) {
  const size = Math.round(Math.min(((tall / 100) * height) / 0.33, width, height));
  const within = (at, room) => Math.round(Math.max(0, Math.min(at, room)));
  return {
    left: within((x / 100) * width - size / 2, width - size),
    top: within((y / 100) * height - size * 0.42, height - size),
    width: size,
    height: size,
  };
}
