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
