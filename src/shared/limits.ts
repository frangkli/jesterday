/** Sizes and counts that both the browser and the server check. */
export const LIMITS = {
  partsPerPost: 25,
  mediaPerPart: 20,
  altLength: 1000,
  taggedPeople: 10,
  pollOptions: 4,
  pollOptionLength: 25,
  pollMinutesMin: 5,
  pollMinutesMax: 7 * 24 * 60,
  scheduledPerPerson: 500,
  imageBytes: 25 * 1024 * 1024,
  gifBytes: 15 * 1024 * 1024,
  videoBytes: 100 * 1024 * 1024,
  videoSeconds: 140,
  name: 50,
  bio: 160,
  location: 30,
  website: 100,
  handleMin: 3,
  handleMax: 15,
  listName: 25,
  listDescription: 100,
  mutedWord: 50,
} as const;

export const HANDLE_PATTERN = /^[a-z0-9_]{3,15}$/i;

/** First words of addresses we use ourselves, because a profile sits at /{handle}. */
export const RESERVED_HANDLES = new Set(
  `about admin api app assets auth blog bookmarks compose drafts explore feed followers following hashtag health
  help home i jesterday lists login logout me media messages mod moderator new notifications official photo post
  posts privacy profile robots rules safety saved scheduled search settings signin signup sitemap start static
  status support terms trends undefined null user users welcome www`.split(/\s+/),
);

export type HandleProblem = "short" | "long" | "characters" | "reserved";

export function handleProblem(handle: string): HandleProblem | null {
  if (!/^\w*$/.test(handle)) return "characters";
  if (handle.length < LIMITS.handleMin) return "short";
  if (handle.length > LIMITS.handleMax) return "long";
  return RESERVED_HANDLES.has(handle.toLowerCase()) ? "reserved" : null;
}

/** What to say about one that someone can't have. The forms and the server say the same. */
export const HANDLE_WORDS: Record<HandleProblem | "taken", string> = {
  short: `A handle has at least ${LIMITS.handleMin} characters.`,
  long: `A handle has at most ${LIMITS.handleMax} characters.`,
  characters: "A handle can only have letters, numbers and _.",
  reserved: "That handle isn’t available.",
  taken: "Someone else has that handle.",
};
