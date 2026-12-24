import { useElementScrollRestoration } from "@tanstack/react-router";
import {
  type ComponentType,
  memo,
  startTransition,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { pageKey } from "#/state/layers.ts";
import { glide } from "#/ui/glide.tsx";

/**
 * Only the rows near the screen are drawn. The others leave a hole of their own height, so a list
 * can grow for as long as you like, and coming back to it costs no more than its first page.
 */
const NEAR = 1200;

/** How tall each row was when it was last drawn. */
const heights = new Map<string, number>();

const watched = new WeakMap<Element, (entry: IntersectionObserverEntry) => void>();
let observer: IntersectionObserver | undefined;

function watch(box: Element, onChange: (entry: IntersectionObserverEntry) => void) {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) watched.get(entry.target)?.(entry);
    },
    { rootMargin: `${NEAR}px 0px` },
  );
  watched.set(box, onChange);
  observer.observe(box);
  return () => observer?.unobserve(box);
}

interface RowsProps<Item extends object> {
  /** Which list this is. The same post can have another height in another one. */
  name: string;
  items: Item[];
  /** Tells them apart, and stays the same when one of them changes. */
  keyOf: (item: Item) => string;
  /** Draws one of them. Has to be the same component every time. */
  row: ComponentType<{ item: Item }>;
}

export function Rows<Item extends object>({ name, items, keyOf, row }: RowsProps<Item>) {
  const keys = items.map(keyOf);
  // Coming back, the page is about to scroll to where it was. What is there has to be drawn now.
  const saved = useElementScrollRestoration({ getElement: () => window, getKey: pageKey });
  const [{ known, holes }] = useState(() => ({
    known: new Set(keys),
    holes: findHoles(name, keys, saved?.scrollY ?? 0),
  }));
  const lastKnown = known.size === 0 ? keys.length : keys.findLastIndex((key) => known.has(key));

  // Measured all at once as the list goes away. One by one, each would lay out the page again.
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    return () => {
      for (const place of element.children)
        if (place instanceof HTMLElement)
          heights.set(`${name} ${place.dataset.key}`, place.getBoundingClientRect().height);
    };
  }, [name]);

  return (
    <div ref={list}>
      {items.map((item, index) => {
        const key = keyOf(item);
        return (
          <Place
            key={key}
            name={key}
            // Taken once. Later the row measures itself.
            hole={holes.get(key)}
            item={item}
            // Memo has no generics, but `item` and `row` belong together by the types above.
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion
            row={row as ComponentType<{ item: object }>}
            // What arrives above the others opens up. More of them at the end are simply there.
            arrives={!known.has(key) && index < lastKnown}
          />
        );
      })}
    </div>
  );
}

/** The rows too far from where the page will be to be drawn, with the height they had. */
function findHoles(name: string, keys: string[], scrollY: number) {
  const holes = new Map<string, number>();
  if (typeof window === "undefined") return holes;
  const [from, to] = [scrollY - NEAR, scrollY + innerHeight + NEAR];
  let top = 0;
  for (const key of keys) {
    const height = heights.get(`${name} ${key}`);
    if (height !== undefined && (top + height < from || top > to)) holes.set(key, height);
    top += height ?? 0;
  }
  return holes;
}

interface PlaceProps {
  name: string;
  item: object;
  row: ComponentType<{ item: object }>;
  hole: number | undefined;
  arrives: boolean;
}

const Place = memo(function Place({ name, item, row: Row, hole: firstHole, arrives }: PlaceProps) {
  const box = useRef<HTMLDivElement>(null);
  const [hole, setHole] = useState(firstHole);
  const [opens] = useState(arrives);

  useEffect(() => {
    if (!box.current) return;
    return watch(box.current, ({ isIntersecting, boundingClientRect: { height }, target }) => {
      // Whatever has the keyboard stays, or it would have nowhere to go on from.
      if (!isIntersecting && target.contains(document.activeElement)) return;
      // There is time for it, so it gives way to whatever someone does meanwhile.
      startTransition(() => setHole(isIntersecting ? undefined : height));
    });
  }, []);

  useLayoutEffect(() => {
    if (opens && box.current) void glide(box.current, 0);
  }, [opens]);

  return (
    <div ref={box} data-key={name} style={{ height: hole }}>
      {hole === undefined && <Row item={item} />}
    </div>
  );
});
