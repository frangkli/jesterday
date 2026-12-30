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

It is an experiment, with no official site, and it doesn’t take contributions. Fork it and make it yours.

- [Run it on a server](docs/deploy.md)
- [How it works](docs/how-it-works.md)

It has what you know from X: threads, photos, videos, polls, quotes, lists, search and live updates. Built with TanStack Start, React, oRPC and Postgres.

## Try it

You need [Vite+](https://viteplus.dev) (`vp`) and Docker.

```sh
vp install
vp run dev
```

Open http://localhost:3000 and sign in as any of the sample people. No account or key needed. Their first waiting posts go out within minutes.

### On a phone

The site only listens to your own machine, because anyone who opens it can sign in as anyone. To reach it from your other devices, use [Tailscale](https://tailscale.com):

```sh
tailscale serve --bg --https=8443 3000
```

`tailscale serve --https=8443 off` ends it.

### Several copies

All checkouts share one database. To give one its own, or when port 54330 is taken:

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

| Command              | What it does                                                                                         |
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

## Licence

[MIT](LICENSE), except the [fonts](src/assets/fonts/OFL.txt), the [sample photos](sample/CREDITS.md) and the [text rules from twitter-text](LICENSES/Apache-2.0.txt).
