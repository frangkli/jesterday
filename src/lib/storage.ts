import * as z from "zod/mini";

/**
 * What is kept in the browser. Not every browser allows it, and it can be full. Then nothing is
 * there to read, and what someone wrote lasts until they close the page.
 */
const attempt = <Result>(act: () => Result) => {
  try {
    return act();
  } catch {
    return null;
  }
};

const keptIn = (storage: () => Storage) => ({
  read: (name: string) => attempt(() => storage().getItem(name)),
  /**
   * What was written as JSON. A version of this site from long ago may have done that, and a page that
   * breaks on it would break every time. So what doesn't fit counts as nothing.
   */
  readAs: <Shape extends z.ZodMiniType>(shape: Shape, name: string) =>
    attempt(() => z.parse(shape, JSON.parse(storage().getItem(name) ?? "null"))),
  write: (name: string, text: string) => attempt(() => storage().setItem(name, text)),
  remove: (name: string) => attempt(() => storage().removeItem(name)),
  names: () => attempt(() => Object.keys(storage())) ?? [],
  clear: () => attempt(() => storage().clear()),
});

/** Until the tab is closed. */
export const tabStorage = keptIn(() => sessionStorage);
/** For good, and for every tab. Names what belongs to somebody after their id. */
export const deviceStorage = keptIn(() => localStorage);

/** For when someone signs out: whoever comes next finds nothing of them. */
export function forgetPerson(personId: string) {
  tabStorage.clear();
  for (const name of deviceStorage.names())
    if (name.includes(` ${personId}`)) deviceStorage.remove(name);
}
