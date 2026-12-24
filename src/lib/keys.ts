const isApple = /Mac|iPhone|iPad/.test(navigator.platform);

/** The key held for shortcuts that work while typing, as it is printed on this keyboard. */
export const MOD = isApple ? "⌘" : "Ctrl";

export const withMod = (event: { metaKey: boolean; ctrlKey: boolean }) =>
  isApple ? event.metaKey : event.ctrlKey;
