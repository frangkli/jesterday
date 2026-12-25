import { useEffect, useEffectEvent, useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  addEventListener("online", onChange);
  addEventListener("offline", onChange);
  return () => {
    removeEventListener("online", onChange);
    removeEventListener("offline", onChange);
  };
};

export const useIsOffline = () =>
  useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  );

/** For what failed without a connection, to go on by itself. */
export function useBackOnline(goOn: () => void) {
  const act = useEffectEvent(goOn);
  useEffect(() => {
    const listener = () => act();
    addEventListener("online", listener);
    return () => removeEventListener("online", listener);
  }, []);
}
