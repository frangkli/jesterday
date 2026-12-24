/** The same numbers every time, so that a sample world can be talked about. */
let state = 44;
export function random() {
  state = (state + 0x6d2b79f5) | 0;
  let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
}

export const between = (low: number, high: number) => low + random() * (high - low);

/** `count` different items, the heavier ones more likely. */
export function draw<Item>(
  items: Iterable<Item>,
  count: number,
  weightOf: (item: Item) => number = () => 1,
): Item[] {
  return Array.from(items, (item) => ({ item, rank: random() ** (1 / weightOf(item)) }))
    .toSorted((a, b) => b.rank - a.rank)
    .slice(0, count)
    .map(({ item }) => item);
}
