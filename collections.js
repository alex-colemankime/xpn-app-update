// Preserve the first item for each ID. Feeds can repeat an entry within a
// page, at a page boundary, or across several categories/collections.
export function uniqueById(items) {
  const seen = new Set();
  return items.filter((item) => item && !seen.has(item.id) && seen.add(item.id));
}
