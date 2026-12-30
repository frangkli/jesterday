# jesterday

A social site like X with one twist: posts, quotes and reposts go out later, never now.

## Rules of the product

- **The wait:** a week at least, a month by default, 18 months at most. Replies, likes, votes and follows are immediate.
- **Nothing makes the wait shorter,** not even on a developer's machine: no skipping time, no going out early. A browser test that needs a post to be out makes that one post due in the database, with `makeDue` from `e2e/posts.ts`.
- **No editing.** Only deleting, and a deletion leaves a note in the feed on the day the post was due.
- **Nobody but its author may learn that a waiting post exists.** Not from a page, a count, a search, a notification, an error message or a live event. `src/server/posts/read.ts` decides what may be seen. Show posts only through it.
- **Replies never get their own row in a home feed**, or people would use them to skip the wait.

## Where things are

| Folder           | What is in it                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `src/shared`     | The API contract, the date rules and text parsing. A phone app will use this too: no React, no server code, no browser page |
| `src/server`     | Queries, publishing, uploads, sign-in                                                                                       |
| `src/server/api` | One file per part of the contract. Thin: check, call, return                                                                |
| `src/routes`     | Pages and addresses. Thin too                                                                                               |
| `src/shell`      | The frame around every page: navigation, side column, what opens over a page                                                |
| `src/features`   | The screens, by subject                                                                                                     |
| `src/ui`         | Buttons, menus, dialogs, headers. Knows nothing about posts                                                                 |
| `src/state`      | What outlives a page: drafts, theme, the composer, recent searches                                                          |
| `src/lib`        | What people do to posts, people and lists, the cache, the API client, browser helpers                                       |
| `migrations`     | Plain SQL. After a change run `vp run db` and `vp run db:types`                                                             |

From `src/shell` down to `src/lib` each folder may import the ones below it, and `src/shared`, never one above. The server imports only `src/shared`. The linter knows this order, see `LAYERS` in `vite.config.ts`.

## Tools

- The machine only provides `vp` and Docker. `vp` installs the Node and pnpm versions pinned in `package.json`.
- Everything else is pinned in `package.json`. A tool that is not on npm goes in `.config/mise.toml`. Never install something globally or change the machine for this project.
- Run things with `vp run <script>` or `vp exec <tool>`. There is no justfile, because everything here is TypeScript.

## Conventions

- `vp run check` must pass: format, lint and types. Never use `tsrs --fast`, it can miss errors. `vp build` also fails when the React Compiler can't take a component, and says why.
- Keep documents short. Say a thing once, and leave out what the reader can see or doesn’t need.
- Comments say why, in plain words. No comment if the code already says it.
- What people notice, or whoever runs a site, goes into `CHANGELOG.md`, under “Next” until that has a number.
- Dates cross the API as ISO text. The server decides what time it is.
- Browser tests also run on machines much slower than yours. Wait for the words that say something is done before you leave a page. `taskset -c 0-2 vp run test:e2e` shows what is impatient, or a fault that only slow phones have.

### API and server

- `/api/v1` only grows. Never rename, remove or tighten something in `src/shared/contract.ts`. A test compares it with `test/api.json` and says what old clients would miss. `vp run api` writes down what is new.
- A new route needs an input in `test/routes.ts` and, if it reads or is about a post, a line in `test/leaks.test.ts`. Tests fail until it has them.
- The reader's time zone says when a day begins: use `startOfDay` and `endOfDay` from `src/server/zone.ts` in queries.
- Transactions go through `transact` in `src/server/db.ts`. Lock posts before people, newer posts before older ones, and people by id.
- What reaches other people at once has a limit: `checkPace` in `src/server/pace.ts`. Call it inside the transaction that does the thing, after locking posts, because it locks the person.
- Telling very many people of a post goes through `left_to_tell` and `src/server/posts/tell.ts`, never inside the transaction that publishes it.
- A stored file is let go with `letGo` inside the transaction and deleted with `removeFiles` after it. See `src/server/media/storage.ts`.
- A new setting goes into `src/server/env.ts`, `deploy/.env.example`, `.railway/railway.ts` and the table in `docs/deploy.md`.
- Log what fails with `logFailure` from `src/server/errors.ts`, never the error itself: Postgres puts the whole row in it, which can be a post that waits.
- A migration must suit the version before it, which still runs while a new one starts. Never change an old one.
- Something that several server processes must know goes through `announce` in `src/server/bus.ts`, inside the transaction.

### Data in the browser

- What pages ask for is in `src/lib/queries.ts`, for a route's loader and its components alike. Use `load` and `orNotFound` from `src/lib/load.ts` in a loader.
- A change on its way to the server is laid over the cached data, not written into it. See `src/lib/changes.ts`.
- Words that say something is done come in `onDone`, once the server has it. A change fails at once without a connection, and what was typed comes back.
- What is kept outside React and shown in several places uses `createOutside` from `src/lib/outside.ts`.
- To hear what the server says while a page is open, use `useLiveEvent` from `src/lib/live.ts`.
- What the browser keeps goes through `src/lib/storage.ts`, under a name that ends with the id of whose it is. It goes when they sign out. JSON is read back with `readAs`, because an older version may have written it.

### Pages and lists

- Write `component:` in the route file itself, or the page ends up in the script that everybody loads first. A test in `e2e/rest.spec.ts` watches how much that is.
- The welcome page is sent neither the frame around the others nor the home feed. Both come through `src/shell/parts.ts`, so import nothing of theirs in `welcome.tsx` or the root.
- What is not in the first HTML goes into `src/shell/overlays.tsx`, or `member-overlays.tsx` when it takes an account to open it.
- What waits for a query stands in `Pages`, which says so when it fails, and a list that goes on ends with `More`. Both are in `src/ui/pages.tsx`.
- Lists of posts are a `Feed`, lists of people a `PeopleList`, anything else long uses `Rows`. They draw only what is near the screen.
- When rows of a list change places, wrap the list in `Gliding`. `Rows` does so itself.
- What someone puts away leaves a line with Undo in its place in lists that are `Selective`, through `foldPost`. Elsewhere a toast says it.

### Dialogs and buttons

- A dialog is a `SharedDialog` with a handle from `createDialog`. When closing would lose something, what is in it says so with `useUnsaved`. For a yes or no there is `ask`.
- Everything that opens over a page calls `useLayer`, so the browser's Back button closes it. What leans on the inside of the router, such as its names in the browser's history, goes into `src/lib/history.ts`.
- Buttons that switch something on and off are a `StateButton`.
- The `aria-label` of a button has the words that show on it, because some people press it by saying them.
- What comes and goes while someone writes is an `Unfold`, and a box that follows the height of what is in it an `AutoHeight`. They go together.

### Looks and words

- Sizes are in rem or steps of `--spacing`, so everything grows with the font size someone chose. Pixels are only for hairlines and corners.
- Colours, sizes and timings come from `src/styles.css` and `src/lib/motion.ts`. What changes colour under a mouse has `press` or `hover-fade`. Sizes for fingers go by `touch:`, the layout of a phone by `max-tablet:`.
- The time between writing and reading is drawn as a `WaitLine`, wherever there is room for it.
- Dates people read go through `src/lib/dates.ts` with `useClock()`, or `Age` and `Day` from `src/ui/time.tsx`. Never `toLocaleString`: the server is in another time zone.
- A photo that can fail to load is a `Picture`. Words of a post that can't be pressed are `PartWords`.
- Videos and GIFs play through `src/features/feed/autoplay.ts`, which knows what is on screen, who asked for less movement and who saves data.
