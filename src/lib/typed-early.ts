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
