/** How long after a press the next one in the same place still counts as part of it. */
const WINDOW = 400;
const NEARBY = 8;

const CONTROL =
  "button, a, input, textarea, label, article, [role=option], [role^=menuitem], [role=tab]";

interface Press {
  time: number;
  x: number;
  y: number;
  control: Element | null;
}

const controlOf = (target: EventTarget | null) =>
  target instanceof Element ? (target.closest(CONTROL) ?? target) : null;

/**
 * The second half of a double click belongs to whatever the first half was on. Things here move
 * when they're pressed: menus close, the composer shrinks, the calendar slides in. Without this,
 * a double click on Post would open the menu of the post that slides under the pointer.
 */
export function keepClicksSteady() {
  let last: Press | null = null;
  let astray = false;

  const onPress = (event: Event) => {
    if (event instanceof PointerEvent && event.type === "pointerdown") {
      const { timeStamp: time, clientX: x, clientY: y } = event;
      const control = controlOf(event.target);
      const again =
        last !== null && time - last.time < WINDOW && Math.hypot(x - last.x, y - last.y) < NEARBY;
      // The way back is the exception: an open photo names the thumbnail that opens it again.
      const undo = last?.control?.getAttribute("data-undo");
      astray = again && control !== last?.control && !(undo && control?.matches(undo));
      last = { time, x, y, control: astray ? (last?.control ?? null) : control };
    }
    // Pressing a button with the keyboard also makes a click, with no pointer behind it.
    if (!astray || (event instanceof MouseEvent && event.type === "click" && event.detail === 0)) {
      return;
    }
    event.stopImmediatePropagation();
    event.preventDefault();
  };

  const types = ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick"];
  for (const type of types) addEventListener(type, onPress, { capture: true });
  return () => {
    for (const type of types) removeEventListener(type, onPress, { capture: true });
  };
}
