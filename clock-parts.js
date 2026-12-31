// "07:00" as hours and minutes; anything unreadable is midnight.
export const hoursAndMinutes = (time) => {
  const [h, m] = String(time || "0:0")
    .split(":")
    .map(Number);
  return [h || 0, m || 0];
};

// "07:00" as the listener's clock writes it: ["7:00", "AM"] (or ["07:00", ""]
// where clocks run to 24 hours).
const TIME_FORMAT = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
export function clockParts(time) {
  const [h, m] = hoursAndMinutes(time);
  const parts = TIME_FORMAT.formatToParts(new Date(2000, 0, 1, h, m));
  const period = parts.find((p) => p.type === "dayPeriod")?.value || "";
  const clock = parts
    .filter((p) => p.type !== "dayPeriod")
    .map((p) => p.value)
    .join("")
    .trim();
  return [clock, period];
}
