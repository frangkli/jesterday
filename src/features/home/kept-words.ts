/**
 * What someone wrote on the welcome page before they had an account. It stays in this tab, also on
 * the way through X, and is waiting in the composer once they are in.
 */
const KEY = "kept-words";

export const keepWords = (words: string) => sessionStorage.setItem(KEY, words);
export const readKeptWords = () => sessionStorage.getItem(KEY);
export const dropKeptWords = () => sessionStorage.removeItem(KEY);
