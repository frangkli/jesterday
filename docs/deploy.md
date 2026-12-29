# Putting it on the internet

There are two ways, and both run the same thing: on [a server of your own](#on-a-server) with Docker, or on [Railway](#on-railway), which looks after the machines for you.

## What you need

|                                                                                | Costs                                                                                                           |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| A domain that you own, where you can add DNS records                           | About $10 to $20 a year                                                                                         |
| [Clerk](https://clerk.com), which signs people in                              | Free up to 50,000 people who come back in a month                                                               |
| A Linux server with 2 GB of memory, **or** Railway’s Hobby plan                | About $5 to $10 a month for either, while the site is small. Railway’s free plan sleeps, and posts don’t go out |
| If you want “Continue with X”: an [X developer account](https://console.x.com) | X charges for what you use, and you pay in advance                                                              |
| If you want GIFs: a key from [KLIPY](https://partner.klipy.com)                | Free                                                                                                            |

## Clerk

> [!NOTE]
> These steps follow Clerk’s documentation, but signing in was only tested with a stand-in for Clerk, never with real keys. If something is wrong, please open an issue.

Do this first, because the site doesn’t start without Clerk’s keys. All of it is in the [Clerk Dashboard](https://dashboard.clerk.com).

1. Create an application.
2. At the top, select **Development**, then **Create production instance**. It asks whether to clone the settings of your development instance or to start with Clerk’s default settings. Take the default ones. When it asks for a domain, type yours.
3. The page **Domains** shows the DNS records that Clerk needs. Add them where you manage your domain. If that is Cloudflare, set them to **DNS only**, or Clerk doesn’t find them. It can take up to two days until they work, though it is often minutes.
4. The home page of the dashboard says what is still missing. Once nothing is, it has a button **Deploy certificates**. Press it, or nobody can sign in. If it isn’t done after a few minutes, [Clerk says what to look at](https://clerk.com/docs/guides/development/deployment/production#deployment-stuck-in-certificate-issuance).
5. On the page **User & authentication**, under **Email**, turn on:
   - **Require email address**
   - **Verify at sign-up**, with **Email verification code**
   - **Sign-in with email**, with **Email verification code**
6. On the same page, turn **Password** off. Leave everything else off too. The site asks for handles and names itself.
7. The page **API keys** has the **Publishable Key**, the **Secret Key** and the **JWKS Public Key**. These go into your settings below.

Only for people you know? On the page **Access mode**, select **Invite-only**, then **Save**. Then add them, and yourself, on the page **Users** with **Create user**. They sign in with the email address you typed there.

Only trying it out? The keys of the development instance work without steps 2, 3 and 4. They begin with `pk_test_` and `sk_test_`, and are for 100 people at most.

### “Continue with X”, if you want it

People can always sign in with their email address, so you can skip this, or add it later. X charges for what your site asks it, from credits that you buy in advance.

1. At Clerk, on the page **SSO connections**, select **Add connection**, then **For all users**, and choose **X/Twitter**. Copy the **Redirect URI** and leave the page open.
2. Sign in to X’s [Developer Console](https://console.x.com) and create an app, with a name, a description and what it is for. The button is called **New App** or **Create App**. X also shows keys now, but Clerk needs others.
3. Open the settings of the app. Next to **User authentication settings**, select **Set up**, and fill in:
   - **App permissions**, if it asks: **Read**
   - **Type of App**: **Web App, Automated App or Bot**
   - **Callback URI / Redirect URL**: the Redirect URI from Clerk
   - **Website URL**: your `APP_URL`
4. Select **Save**. X shows a **Client ID** and a **Client Secret**, and the secret only this once. Paste both at Clerk and select **Save** there too.
5. In your settings below, set `SIGN_IN_WITH_X` to `true`. Only then does the sign-in page have the button.

X moves and renames things now and then. If something isn’t where this says, look at [Clerk’s own steps for X](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/x-twitter). With the keys of a development instance, steps 1 and 5 are enough.

## On a server

Point the domain at the server first: an `A` record with its address, and an `AAAA` record if it has an IPv6 address too. If there is a firewall in front of it, open the ports 80 and 443.

Install [Docker](https://docs.docker.com/engine/install/) if `docker --version` doesn’t say 25 or more:

```sh
curl -fsSL https://get.docker.com | sh
```

Get the site and fill in its settings. The file explains each of them, and the first four are needed.

```sh
git clone https://github.com/frangkli/jesterday.git
cd jesterday/deploy
install -m 600 .env.example .env
nano .env
```

Does the server have only 1 GB of memory? Building the site takes about that much, now and with every newer version, and would fail. Set some of the disk aside to stand in for memory, as `root`:

```sh
fallocate -l 2G /swap && chmod 600 /swap && mkswap /swap && swapon /swap
echo '/swap none swap sw 0 0' >> /etc/fstab
```

The second line keeps it after a restart of the server. Once the site runs, it takes 150 to 400 MB.

Start it:

```sh
./up.sh
```

The first time takes a few minutes. It builds the site, looks at your settings, prepares the database, starts everything and gets a certificate for HTTPS. If a setting is missing or wrong, it says which one and stops.

At the end it says where the site runs. The site starts again by itself after a crash or a restart of the server. Go on with [checking it](#checking-it).

**What runs.** Postgres with the database, the site itself, and [Caddy](https://caddyserver.com), which takes care of HTTPS. Only Caddy can be reached from outside. The posts, the photos and the certificates are in three Docker volumes. `docker compose down` leaves these alone, and `docker compose down --volumes` deletes them.

**Your own changes** to how it runs, such as other ports, go into a file `deploy/compose.override.yaml`. Docker reads it too, and upgrades leave it alone.

## On Railway

> [!NOTE]
> These steps follow Railway’s documentation, and the image is tested, but nobody has walked all of this way yet. If a step is wrong, please open an issue.

On your own computer you need [Vite+](https://viteplus.dev) and the [Railway CLI](https://docs.railway.com/cli). In your copy of this repository:

```sh
vp install
railway login
railway init
railway config apply
```

`railway init` makes an empty project. `railway config apply` reads [.railway/railway.ts](../.railway/railway.ts), shows what it would add and asks before it does: the database, a bucket for photos and videos, and a service called `web`. The bucket is in the east of the USA. To have it elsewhere, change `region` in that file first, because it can’t move later.

Then:

1. `railway domain social.example.com --service web`, with your domain. It prints the DNS records to add. A domain with nothing in front, such as `example.com`, only works where its DNS records can point to another name. Cloudflare and Namecheap can do that. GoDaddy, Squarespace, Hostinger and Route 53 can’t, so use a name in front there.
2. On Railway, open `web` and its **Variables**. Add `APP_URL`, `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`, and any others you want from the [settings](#settings). Everything about the database and the bucket is there already.
3. `railway up --service web` sends the code, builds it and starts it. If a setting is wrong, the log says which one, and what ran before goes on.

To have every push go live by itself, fork the repository on GitHub. In the **Settings** of `web`, under **Service Source**, press **Connect Repo**, and turn on **Wait for CI**.

## Checking it

```sh
docker compose exec web node scripts/check.mjs          # on a server, in the folder deploy
railway ssh --service web -- node scripts/check.mjs     # on Railway
```

The first `railway ssh` asks to register an SSH key of yours with Railway.

This looks at what the site can’t know when it starts: whether your domain leads to it, whether the keys and the settings at Clerk fit, and whether a photo can be sent and seen. It says what to change.

Then sign up yourself and write a post. It goes out in a week at the soonest. Nothing shortens that, not even for you.

If the domain doesn’t answer, the reason is usually in `docker compose logs caddy`: the DNS record doesn’t lead to the server yet, or something keeps port 80 or 443 closed.

## Looking after it

|                      | On a server, in the folder `deploy`           | On Railway                                                                                |
| -------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Read the log         | `docker compose logs --follow --tail 100 web` | `railway logs --service web`                                                              |
| Is it well?          | `docker compose ps`                           | **Deployments** of `web`                                                                  |
| Take a newer version | `git pull && ./up.sh`                         | `git pull && railway up --service web`                                                    |
| Go back              | `git checkout <version> && ./up.sh`           | The three dots beside an earlier deployment, **Rollback**. On the Hobby plan for 72 hours |
| Change a setting     | Change `.env`, then `./up.sh`                 | **Variables** of `web`                                                                    |

**When something fails,** people see a number, such as “error 48213077”. It is in the log too, with what went wrong.

**When all of it is slow,** it may be one visitor who asks for very much. What people send has limits, but reading has none. Then put something in front of the site that limits how often one address may ask.

**A newer version** changes the database first, while the old one still runs. If that fails, the database stays as it was and the old version goes on. Otherwise the new one takes over. On a server, a page that is asked for in that moment takes about 3 seconds longer. Make a [backup](#backups) before, and look in [CHANGELOG.md](../CHANGELOG.md) whether it needs anything from you.

**Going back** works without touching the database. What the newer version added to it stays there, unused. After an upgrade, the last line of `up.sh` says which version ran before, and the command that brings it back. `git switch main` leads forward again.

**Space.** The log keeps the last 100 MB of each part. Old versions stay on the disk until you run `docker image prune` and `docker builder prune`.

**Postgres.** The version is fixed in `deploy/compose.yaml`. Small updates come with a newer version of the site. Postgres can’t open the files of another major version, so a jump like 18 to 19 needs a backup before and a restore after.

### Reports

People can report a post or a person. Nobody is told by itself, so look now and then:

```sh
docker compose exec web node scripts/moderate.mjs reports          # on a server
railway ssh --service web -- node scripts/moderate.mjs reports     # on Railway
```

|                                 |                                                                                                                                                           |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reports`                       | What was reported, the most reported first                                                                                                                |
| `dismiss <address>`             | Nothing is wrong with it. Its reports go away                                                                                                             |
| `remove-post <address>`         | Deletes a post or a reply. In feeds a post leaves the same note as one that its author deleted. It doesn’t say what it was, or who removed it             |
| `remove-person <handle> --sure` | Deletes someone with everything they made, their account at Clerk, and what is still waiting. Without `--sure` it only shows whom you are about to delete |

The address is the one in the browser. Someone who was removed can sign up again. To keep them out, put their email address on the **Blocklist** at Clerk, which takes its paid plan. Look the address up there first, because it is gone afterwards.

Posts that still wait don’t show up here, not even for you. If you try to remove one, it says that it doesn’t exist.

## Backups

### On a server

In the folder `deploy`, while the site runs:

```sh
./backup.sh
```

This makes a folder such as `backup/2026-12-28_040000`, with `app.dump`, the database, and `media.tar`, the photos and videos. To have them elsewhere, name a folder: `./backup.sh /mnt/disk`. When the photos are in a bucket, `media.tar` is empty.

For a backup every night, run `crontab -e` and add this line, with the folder where yours is:

```
0 4 * * * /root/jesterday/deploy/backup.sh
```

The last seven stay, so you can go back to a day before something broke. Each has every photo and video, so they need seven times the space. `KEEP=3 ./backup.sh` keeps three, and in the line above it goes in front of the path too.

Copy the folder `backup` to another machine now and then, and `.env` as well. They hold everything that people keep secret here. On the server only your account can read them, so take care that it stays that way with the copies.

To restore, on the same server or on a new one with the same `.env`, look with `ls backup` which there are, and put the one you want into the first line:

```sh
from=backup/2026-12-28_040000
docker compose stop web
docker compose up --wait postgres
docker compose exec -T postgres pg_restore -U postgres -d postgres --clean --if-exists --create < $from/app.dump
docker compose run --rm -T --no-deps web tar -C /app/media -x < $from/media.tar
./up.sh
```

This replaces the whole database with the one from the backup, so what people wrote or deleted since then is as it was on that day. Posts that came due in the meantime go out at once. Try it once before you need it.

### On Railway

Open the database and its tab **Backups**. Choose a schedule: on the Hobby plan there is none at first. **Restore** is in the same place, and only prepares it: nothing is restored until you press **Deploy** at the top of the project. The bucket has no backups. Copy it with a tool like [rclone](https://rclone.org/s3/) and the keys in its tab **Credentials**.

## Settings

On a server they are in `deploy/.env`, on Railway in the variables of `web`, and on a developer’s machine in `.env.development.local`. The site looks at them when it starts.

|                                                                                                          |                  |                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_URL`                                                                                                | Needed           | Where people find the site, such as `https://example.com`. It needs a domain or a subdomain of its own                                                            |
| `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`                                                              | Needed           | From Clerk’s page **API keys**                                                                                                                                    |
| `DATABASE_PASSWORD`                                                                                      | Only on a server | Any long password, between the quotes. The database keeps the first one it gets. If you change it later, `up.sh` says how to make the new one count               |
| `DATABASE_URL`                                                                                           | Set for you      | Postgres 18, such as `postgres://user:password@host:5432/app`                                                                                                     |
| `CLERK_JWT_KEY`                                                                                          | Better with it   | The **JWKS Public Key** from the same page, with all its lines. Without it the server asks Clerk for it                                                           |
| `SIGN_IN_WITH_X`                                                                                         | If you want it   | `true` shows “Continue with X”, once [X is set up at Clerk](#continue-with-x-if-you-want-it)                                                                      |
| `KLIPY_KEY`                                                                                              | For GIFs         | In KLIPY’s [partner panel](https://partner.klipy.com): **Add Platform**, then create a key. It allows 100 searches an hour until you press **Request Production** |
| `TERMS_URL`, `PRIVACY_URL`                                                                               | If you have them | Addresses of your own pages. The site links to them where people sign in, at the side, and under “How it works”                                                   |
| `BUCKET_ENDPOINT`, `BUCKET_NAME`, `BUCKET_KEY_ID`, `BUCKET_SECRET`, `BUCKET_REGION`, `BUCKET_PATH_STYLE` | Set on Railway   | A bucket for photos and videos instead of the disk. [More below](#a-bucket)                                                                                       |
| `UPLOAD_MB_PER_DAY`                                                                                      | If you like      | How many megabytes of photos and videos one person may send in a day: 5000 unless you change it, and at least 150. Lower it when your disk is small               |
| `MEDIA_DIR`                                                                                              | Set for you      | The folder for photos and videos when there is no bucket                                                                                                          |
| `PUBLISH_EVERY_MS`                                                                                       | Leave it         | How often the server looks for posts that are due. Every 1000 milliseconds                                                                                        |
| `LOCAL_TOOLS`                                                                                            | Never            | Sample people whom anyone can sign in as, for developers                                                                                                          |

### A bucket

A photo can have 25 MB and a video 100 MB, so a lively site fills a small disk. `UPLOAD_MB_PER_DAY` slows that down, and a bucket ends it. Any storage that speaks S3 will do. `BUCKET_ENDPOINT` is its address without the bucket, such as `https://s3.example.com`. `BUCKET_REGION` is `auto` when you leave it out. Most services have an address for each bucket, such as `media.s3.example.com`. For one that puts the name behind it, `s3.example.com/media`, as MinIO does, set `BUCKET_PATH_STYLE=true`.

Browsers send files there themselves, so the bucket has to allow `GET`, `HEAD` and `PUT` from your `APP_URL`, with any header, in its CORS rules. The bucket itself stays private.

Choose before people come. What is on the disk doesn’t move by itself.

### More than one server process

One process serves about 35 home pages or 70 single posts a second. For more, or so that one can fail, any number can share one database. On a server, `deploy/compose.override.yaml` makes it two:

```yaml
services:
  web: { scale: 2 }
```

On Railway, add `replicas: 2` to `web` in `.railway/railway.ts` and run `railway config apply`. Processes on different servers need a bucket, because they can’t share a folder. Each opens up to 16 connections to Postgres, which takes 100 in all unless you raise its `max_connections`.

### Changing how it is deployed

`vp run test:deploy` starts all of this on your own machine, with a stand-in for Clerk, and uses it in a browser. CI does the same for every change.

## What you are responsible for

This is your site, with your rules. The [licence](../LICENSE) comes without any warranty.

- **Reports.** Somebody has to read them and act. In many countries the law says how fast.
- **Privacy.** The database has what people wrote, whom they follow, mute, block and report, and what they liked. Email addresses are at Clerk. KLIPY sees who looks at a GIF. The log can have addresses of visitors. Many countries want a page that says all this.
- **Posts that wait.** The site keeps them secret from everyone. It can’t from you: whoever can open the database can read them. So can whoever gets hold of a backup.
- **Terms.** Say what isn’t allowed on your site, and what you do about it.
- **Leaving.** People can delete their account in the settings, and everything they made goes with it. Your backups still have it, so don’t keep copies of them forever.
- **Upgrades.** Repairs for security go into the newest version only. On GitHub, **Watch** tells you of new ones, and [CHANGELOG.md](../CHANGELOG.md) says what is in them.
