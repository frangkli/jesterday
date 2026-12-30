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
import { flushSync } from "react-dom";

import { pageKey } from "#/lib/history.ts";
import { Gliding } from "#/ui/gliding.tsx";
import { IsOutOfSight } from "#/ui/picture.tsx";

/**
 * Only the rows near the screen are drawn. The others leave a hole of their own height, so a list
 * can grow for as long as you like, and coming back to it costs no more than its first page.
 */
const NEAR = 1200;
/** About as tall as a row with a few words. For those that were never drawn. */
const USUAL = 160;

/** More posts than most screens have room for. */
const IN_SIGHT = 5;

/** How tall each row was when it was last drawn. */
const heights = new Map<string, number>();

/** A height leaves a hole that tall. Without one, the row is drawn. */
type SetHole = (height: number | undefined) => void;
const watched = new WeakMap<Element, SetHole>();
let observer: IntersectionObserver | undefined;

function watch(box: Element, setHole: SetHole) {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting, boundingClientRect } of entries) {
        // Whatever has the keyboard stays, or it would have nowhere to go on from.
        if (!isIntersecting && target.contains(document.activeElement)) continue;
        // There is time for it, so it gives way to whatever someone does meanwhile.
        startTransition(() =>
          watched.get(target)?.(isIntersecting ? undefined : boundingClientRect.height),
        );
      }
    },
    { rootMargin: `${NEAR}px 0px` },
  );
  watched.set(box, setHole);
  observer.observe(box);
  return () => observer?.unobserve(box);
}

/** Draws the first rows right now, for whoever is on the way there. The observer would be too late. */
export function drawTop() {
  flushSync(() => {
    for (const box of document.querySelectorAll("[data-key]"))
      if (box.getBoundingClientRect().top + scrollY < innerHeight) watched.get(box)?.(undefined);
  });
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
  const [holes] = useState(() => findHoles(name, keys, saved?.scrollY ?? 0));
  const [atFirst] = useState(items.length);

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
    <Gliding box={list} letsIn>
      <div ref={list}>
        {items.map((item, index) => {
          const key = keyOf(item);
          return (
            <RowPlace
              key={key}
              name={key}
              // Taken once. Later the row measures itself.
              hole={holes.get(key)}
              isLater={index >= atFirst}
              isBelow={index >= IN_SIGHT}
              item={item}
              // Memo has no generics, but `item` and `row` belong together by the types above.
              // oxlint-disable-next-line typescript/no-unsafe-type-assertion
              row={row as ComponentType<{ item: object }>}
            />
          );
        })}
      </div>
    </Gliding>
  );
}

/**
 * The rows too far from where the page will be to be drawn, with the height they had. Those above it
 * that never were drawn stay out too: the page goes back by how tall everything was, a guess
 * included. They are drawn right after, and then the browser keeps what is seen where it is.
 */
function findHoles(name: string, keys: string[], scrollY: number) {
  const holes = new Map<string, number>();
  if (typeof window === "undefined") return holes;
  const [from, to] = [scrollY - NEAR, scrollY + innerHeight + NEAR];
  let top = 0;
  for (const key of keys) {
    const height = heights.get(`${name} ${key}`);
    if (height !== undefined) {
      const bottom = top + height;
      const isGuess = height === USUAL && bottom <= scrollY;
      if (bottom < from || top > to || isGuess) holes.set(key, height);
    }
    top += height ?? 0;
  }
  return holes;
}

interface RowPlaceProps {
  name: string;
  item: object;
  row: ComponentType<{ item: object }>;
  hole: number | undefined;
  /** The list has grown by it. Twenty at once would hold up a phone, and most are far away. */
  isLater: boolean;
  isBelow: boolean;
}

const RowPlace = memo(function RowPlace({
  name,
  item,
  row: Row,
  hole: firstHole,
  isLater,
  isBelow,
}: RowPlaceProps) {
  const box = useRef<HTMLDivElement>(null);
  const [hole, setHole] = useState(isLater ? USUAL : firstHole);

  // Unless someone was faster than the list, and is waiting at its end.
  useLayoutEffect(() => {
    if (isLater && box.current && box.current.getBoundingClientRect().top < innerHeight)
      // oxlint-disable-next-line react/set-state-in-effect -- Only now is it known where it is.
      setHole(undefined);
  }, [isLater]);

  useEffect(() => {
    if (!box.current) return;
    return watch(box.current, setHole);
  }, []);

  return (
    <div ref={box} data-key={name} data-below={isBelow || undefined} style={{ height: hole }}>
      <IsOutOfSight value={isBelow}>{hole === undefined && <Row item={item} />}</IsOutOfSight>
    </div>
  );
});
