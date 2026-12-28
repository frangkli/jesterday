<img src="assets/icon.svg" width="64" height="64" alt="">

# jesterday

A social site where nothing goes out now. You write a post and people read it a month later, or on another day you choose, from a week to 18 months away. You can’t change it in between. Replies and likes are immediate.

## Run it

You need [Vite+](https://viteplus.dev) (`vp`), which brings the right Node and pnpm, and Docker, for the database.

```sh
vp install
vp run dev
```

Open http://localhost:3000. The database comes with sample people and posts: sign in as any of them, or as someone new. Nothing needs an account or a key.

The menu at the bottom left has **Local tools**, to be someone else. There is no way to skip the wait, not even here. The sample people have posts waiting too, and the first ones go out within days.

### On a phone

The site only listens to your own machine, because the local tools let anyone be anyone. To open it on your other devices, and only there, use [Tailscale](https://tailscale.com):

```sh
tailscale serve --bg --https=8443 3000
```

It prints an `https://` address, which is also what adding the site to the home screen needs. `tailscale serve --https=8443 off` ends it.

## Scripts

|                           |                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------- |
| `vp run dev`              | Database, sample data and the site, which follows your edits                                      |
| `vp run check`            | Format, lint and types. `vp check --fix` repairs what it can                                      |
| `vp build && vp test run` | Tests. Some of them start the built server                                                        |
| `vp run test:e2e`         | Tests in a browser. Once before: `PLAYWRIGHT_BROWSERS_PATH=0 vp exec playwright install chromium` |
| `vp run db`               | Database and sample data alone                                                                    |
| `vp run db:types`         | Types for the tables, after a change in `migrations`                                              |
| `vp run start`            | The built site, as it runs on a server                                                            |

`vp run db --reset` starts over with fresh sample data.

## Folders

|                                     |                                                                                              |
| ----------------------------------- | -------------------------------------------------------------------------------------------- |
| `src/shared`                        | What the server and every client agree on: the API, dates, text                              |
| `src/server`                        | Database, publishing, uploads, sign-in, the API                                              |
| `src/routes`                        | Addresses, and what each of them loads                                                       |
| `src/features`                      | The screens, by subject                                                                      |
| `src/shell`, `src/state`, `src/lib` | The frame around every page, what lasts between pages, and browser helpers                   |
| `src/ui`                            | Buttons, menus, dialogs, icons                                                               |
| `migrations`                        | The tables, in plain SQL                                                                     |
| `sample`                            | The people and posts it comes with                                                           |
| `test`, `e2e`                       | Tests that need the whole server, and tests in a browser. Others stand beside what they test |

How things are done here is in [AGENTS.md](AGENTS.md).

## For real

Settings are environment variables, checked in `src/server/env.ts`. On your own machine they go in `.env.development.local`.

|                                                                                     |                       |                                                                                                |
| ----------------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                      | Needed                | Postgres 18                                                                                    |
| `APP_URL`                                                                           | On a server           | Where people reach it, such as `https://example.com`                                           |
| `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`                                         | To let people sign in | From [Clerk](https://clerk.com), under API keys                                                |
| `CLERK_JWT_KEY`                                                                     | Better with it        | The “JWKS Public Key” in the same place. Without it the server asks Clerk for it               |
| `BUCKET_ENDPOINT`, `BUCKET_NAME`, `BUCKET_KEY_ID`, `BUCKET_SECRET`, `BUCKET_REGION` | On a server           | Any S3-compatible bucket, for photos and videos. Without one they go in the folder `MEDIA_DIR` |
| `KLIPY_KEY`                                                                         | For GIFs              | From [KLIPY](https://klipy.com). Without it there is no GIF button                             |
| `LOCAL_TOOLS`                                                                       | Never on a server     | Sample people to sign in as                                                                    |

**Clerk.** Under “User & authentication”: email on for sign-up and sign-in, with a verification code and without a password. Under “SSO connections”: X. The site keeps its own handles and names, so everything else there can stay off.

**Railway.** `.railway/railway.ts` describes the site, its database and its bucket. Nothing reads it by itself:

1. `railway config plan` shows what would change, and `railway config apply` does it.
2. Type the Clerk and KLIPY keys into the variables of `web`, and give it a domain. It doesn’t start without one.
3. From then on every push to `main` goes live once CI has passed.

Created in [T3 Code](https://t3.codes).
