# jesterday

A social site like X with one twist: posts, quotes and reposts go out later, never now.

## Rules of the product

- **The wait:** a week at least, a month by default, 18 months at most. Replies, likes, votes and follows are immediate.
- **No editing.** Only deleting, and a deletion leaves a note in the feed on the day the post was due.
- **Nobody but its author may learn that a waiting post exists.** Not from a page, a count, a search, a notification, an error message or a live event. `src/server/posts/read.ts` decides what may be seen. Show posts only through it.
- **Replies never get their own row in a home feed**, or people would use them to skip the wait.

## Where things are

|                  |                                                                                                                             |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `src/shared`     | The API contract, the date rules and text parsing. A phone app will use this too: no React, no server code, no browser page |
| `src/server`     | Queries, publishing, uploads, sign-in                                                                                       |
| `src/server/api` | One file per part of the contract. Thin: check, call, return                                                                |
| `src/routes`     | Pages and addresses. Thin too                                                                                               |
| `src/features`   | The screens, by subject                                                                                                     |
| `src/ui`         | Buttons, menus, dialogs. Knows nothing about posts                                                                          |
| `src/lib`        | Browser helpers, the API client, the cache                                                                                  |
| `migrations`     | Plain SQL. After a change run `vp run db` and `vp run db:types`                                                             |

## Conventions

- `vp run check` must pass: format, lint and types. Never use `tsrs --fast`, it can miss errors.
- `/api/v1` only grows. Never rename, remove or tighten something in `src/shared/contract.ts`.
- A new route needs an input in `test/routes.ts` and, if it reads or is about a post, a line in `test/leaks.test.ts`. Tests fail until it has them.
- Dates cross the API as ISO text. The server decides what time it is.
- Transactions go through `transact` in `src/server/db.ts`. Lock posts before people, newer posts before older ones, and people by id.
- A change on its way to the server is laid over the cached data, not written into it. See `src/lib/posts.ts`.
- Something that several server processes must know goes through `announce` in `src/server/bus.ts`, inside the transaction.
- Colours, sizes and timings come from `src/styles.css` and `src/lib/motion.ts`.
- Comments say why, in plain words. No comment if the code already says it.
