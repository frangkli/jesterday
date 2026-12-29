<img src="assets/icon.svg" width="64" height="64" alt="">

# jesterday

A social site where nothing goes out now. You write a post and people read it a month later, or on another day you choose, from a week to 18 months away. You can’t change it in between. Replies and likes are immediate.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/home-dark.webp">
  <img src="docs/pictures/home-light.webp" alt="The home feed. Each post says when it was written, and the next ones of your own to go out are listed at the side.">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/phone-dark.webp">
  <img src="docs/pictures/phone-light.webp" alt="Three phones: choosing a day for a post, the post on its way with a line from today to that day, and someone’s post that went out six months after it was written.">
</picture>

It is an experiment, and there is no official site. Take it, run it, change it.

- **Try it** on your own machine with sample people and posts: two commands, below.
- **Put it on the internet**, on a server of your own with one command, or on Railway: [docs/deploy.md](docs/deploy.md).
- **Read how it works**, from pressing Post to the feed a month later: [docs/how-it-works.md](docs/how-it-works.md).
- **Take part**: [CONTRIBUTING.md](CONTRIBUTING.md).

It has what you know from X: feeds, threads, photos, videos, polls, quotes, lists, search, live updates and keyboard shortcuts. It is built with TanStack Start, React with its compiler, oRPC and one Postgres database, which is also the queue, the search and the live channel.

## Try it

You need [Vite+](https://viteplus.dev) (`vp`), which brings the right Node and pnpm, and Docker, for the database.

```sh
vp install
vp run dev
```

Open http://localhost:3000 and sign in as any of the sample people, or as someone new. Nothing needs an account or a key.

The menu at the bottom left has **Local tools**, to be someone else. There is no way to skip the wait, not even here. The sample people have posts waiting too, and the first ones go out within minutes.

### On a phone

The site only listens to your own machine, because the local tools let anyone be anyone. To open it on your other devices, and only there, use [Tailscale](https://tailscale.com):

```sh
tailscale serve --bg --https=8443 3000
```

It prints an `https://` address, which is also what adding the site to the home screen needs. `tailscale serve --https=8443 off` ends it.

### Several copies

All checkouts on a machine share one Postgres and one database. To give a checkout its own, or when port 54330 is taken, write this in two files that Git ignores:

```sh
# .env
COMPOSE_PROJECT_NAME=jesterday-two
POSTGRES_PORT=54331
```

```sh
# .env.development.local
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54331/app
```

Postgres runs until `docker compose down`.

## Scripts

|                      |                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------- |
| `vp run dev`         | Database, sample data and the site, which follows your edits                                         |
| `vp run check`       | Format, lint and types. `vp check --fix` repairs what it can                                         |
| `vp run test`        | Builds the site and tests the server and everything without a browser                                |
| `vp run test:e2e`    | Tests in a browser, which it fetches the first time                                                  |
| `vp run test:deploy` | Starts the site as on a server, in containers, and uses it                                           |
| `vp run preview`     | The built site on your own machine                                                                   |
| `vp run db`          | Database and sample data alone. With `--reset` it deletes everything in the database and starts over |
| `vp run db:types`    | Types for the tables, after a change in `migrations`                                                 |
| `vp run api`         | Writes down what is new in the API, after a change in `src/shared/contract.ts`                       |

## Folders

|                                    |                                                                                              |
| ---------------------------------- | -------------------------------------------------------------------------------------------- |
| `src/shared`                       | What the server and every client agree on: the API, dates, text                              |
| `src/server`                       | Database, publishing, uploads, sign-in, the API                                              |
| `src/routes`                       | Addresses, and what each of them loads                                                       |
| `src/shell`                        | The frame around every page                                                                  |
| `src/features`                     | The screens, by subject                                                                      |
| `src/ui`                           | Buttons, menus, dialogs, icons                                                               |
| `src/state`                        | What outlives a page: drafts, theme, the composer                                            |
| `src/lib`                          | What people do to posts, people and lists, the cache, the API client, browser helpers        |
| `migrations`                       | The tables, in plain SQL                                                                     |
| `sample`                           | The people and posts it comes with, all of them invented                                     |
| `test`, `e2e`                      | Tests that need the whole server, and tests in a browser. Others stand beside what they test |
| `deploy`, `Dockerfile`, `.railway` | How it gets onto a server                                                                    |

How things are done here is in [AGENTS.md](AGENTS.md).

## Licence

[MIT](LICENSE), for everything written here. The rules for links, mentions and hashtags in `src/shared/text.ts` follow twitter-text ([Apache 2.0](LICENSES/Apache-2.0.txt)). The fonts are under the [Open Font License](src/assets/fonts/OFL.txt). The sample photos are in the public domain, and [CREDITS.md](sample/CREDITS.md) says who took them.

Created in [T3 Code](https://t3.codes).
