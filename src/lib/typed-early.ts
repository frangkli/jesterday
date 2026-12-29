import { type RefObject, useEffectEvent, useLayoutEffect } from "react";

/**
 * On a slow connection people type before the page is alive. React doesn't hear of that and would
 * put back what the server wrote, so it is told.
 */
export function useTypedEarly(
  field: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
  onChange: (value: string) => void,
) {
  const tell = useEffectEvent(onChange);
  useLayoutEffect(() => {
    const typed = field.current?.value;
    if (typed) tell(typed);
  }, [field]);
}

/**
 * For a page that opens the composer by itself. Whoever types before it is there means it for the
 * composer, and not for the shortcuts of the page. This is in the first HTML, as in early-clicks.ts.
 */
export const KEEP_TYPED = `(()=>{
let typed="";
const keep=(event)=>{
if(event.key.length>1||event.ctrlKey||event.metaKey||event.altKey||event.target.closest("input,textarea"))return;
typed+=event.key;
event.preventDefault();
event.stopImmediatePropagation();
};
const give=({target})=>{
if(!target.matches("textarea"))return;
removeEventListener("keydown",keep,true);
removeEventListener("focusin",give);
queueMicrotask(()=>document.execCommand("insertText",false,typed));
};
addEventListener("keydown",keep,true);
addEventListener("focusin",give);
})()`;
