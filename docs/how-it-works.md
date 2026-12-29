# How it works

One Node server and one Postgres database. Postgres keeps the posts, and is also the queue, the search and the way server processes talk to each other, so there is nothing else to run. Any number of servers can share one database.

```mermaid
flowchart LR
  write[Press Post] -->|saved with its day| wait[(Waits in Postgres)]
  wait -->|every second: what is due?| out[Goes out]
  wait -->|deleted by its author| note[Leaves a note on its day]
  out -->|same transaction| rows[Counts, search, hashtags, whoever it names]
  out -->|when it commits| tell[Every open page hears of it]
  out -->|right after, slice by slice| asked[Whoever asked to be told]
```

## The wait

A post is a row in `posts` with the day it is due and no `published_at`. Every server asks once a second what is due and takes up to a hundred at a time, with `FOR UPDATE SKIP LOCKED`, so two servers never hold the same post. If a hundred fail together they are tried one by one, and one that fails is left alone for a minute, so it holds up nobody else. `/health` says when posts are late, and fails when they don’t go out. → [publish.ts](../src/server/posts/publish.ts), [publisher.ts](../src/server/posts/publisher.ts)

Setting `published_at` comes last, under a lock that one process holds at a time. Otherwise a feed could be read while an earlier moment is still on its way, believe it had everything up to now, and miss that post for good.

Deleting empties a post at once and keeps the row. When its day comes the publisher gives it a time like any other, and the feed shows a note. → [remove.ts](../src/server/posts/remove.ts)

## Who may see it

`whyHidden` and `loadPosts` in [read.ts](../src/server/posts/read.ts) are the only way from a row to something people see. A post that waits exists for its author alone: for everyone else the answer is the same as for an address that never was, with the same words and the same page.

[leaks.test.ts](../test/leaks.test.ts) asks every route of the API for a waiting post as somebody else. A new route makes it fail until it is covered.

## Who hears of it

A change calls `announce` inside its transaction, which is Postgres `NOTIFY`: every server hears of it when the transaction commits, and nobody when it doesn’t. The servers pass it on to open pages over one long answer (server-sent events). Postgres keeps no messages, so whoever connects again first asks for what they missed. → [bus.ts](../src/server/bus.ts), [live.ts](../src/server/live.ts), [client.ts](../src/shared/client.ts)

Whoever a post names or quotes gets a notification in the transaction that publishes it. Those who asked to be told of someone’s posts can be hundreds of thousands, so they are told a thousand at a time, between two rounds of publishing. How far that got is a row too, so a restart forgets nobody. → [tell.ts](../src/server/posts/tell.ts)

## Feeds

- **Following** is the newest first.
- **For you** gives each post a place: the time it went out, 90 minutes later each time its likes double, 4 hours later if you follow its author, a day later if it is yours. A place never depends on the time of now, so an index can keep the order and the next page always starts where the last one ended. → [home.ts](../src/server/feeds/home.ts)

A feed never moves while you read. New posts wait behind a button.

## In the browser

The first page is written by the server and has its data in it. After that, pages ask the API and keep the answers in one cache (TanStack Query).

**What you do to posts, people and lists is never written into the cache before the server has answered.** It is laid over what is cached while it is on its way. When it fails, it is simply gone: nothing has to be undone, and an answer that arrives in between can’t wipe it. → [changes.ts](../src/lib/changes.ts), [posts.ts](../src/lib/posts.ts)

What you write is kept in the browser with every letter, and in your account when you save it as a draft. → [draft.ts](../src/state/draft.ts)

## The API

[contract.ts](../src/shared/contract.ts) describes every route once. The server implements it, the site calls it, and its types reach from the database to the button. It is plain HTTP under `/api/v1`, made to serve a phone app as well. Old apps stay installed, so it only grows.

## Sign-in

[Clerk](https://clerk.com) checks who somebody is, with a code by email or with X, and keeps the email address. Names, handles and everything else are kept here. Without Clerk’s keys a server only starts on a developer’s machine, with the sample people. → [clerk.ts](../src/server/auth/clerk.ts)
