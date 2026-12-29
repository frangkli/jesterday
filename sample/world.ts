import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import path from "node:path";

import type { Insertable } from "kysely";

import { typeOf } from "#/server/media/file.ts";
import { mediaUrl } from "#/server/media/url.ts";
import { type StoredMedia, type StoredPart, toJson } from "#/server/posts/parts.ts";
import type { DB } from "#/server/schema.gen.ts";
import type { DraftBody, LinkCard, Notification } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";
import { type EntityType, parseEntities } from "#/shared/text.ts";

import { FOLLOWED_BY_ME, ME, NEW_FOLLOWERS, PEOPLE } from "./people.ts";
import { type ClipName, CLIPS, type PhotoName, PHOTOS } from "./photos.ts";
import {
  DRAFTS,
  LINKS,
  LISTS,
  POSTS,
  REPOSTS,
  type SampleDeletion,
  type SamplePost,
} from "./posts.ts";
import { between, draw, random } from "./random.ts";
import { FIRST_NAMES, LAST_NAMES } from "./readers.ts";

const DELETED = "(deleted)";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const READERS = 640;

/** "3h" in milliseconds. */
function span(text: string) {
  const unit = { m: MINUTE, h: HOUR, d: DAY }[text.slice(-1)];
  if (!unit) throw new Error(`${text} is not a time`);
  return Number.parseInt(text, 10) * unit;
}

interface Person {
  id: string;
  handle: string;
  joined: number;
  known: number;
}
interface Post {
  id: string;
  author: Person;
  at: number;
  isReply: boolean;
  likes: number;
  mine: SamplePost["mine"];
}

/**
 * Turns the content of this folder into rows and files, with `now` as the present. Everything is
 * made in memory first, because so much of it refers to the rest. Counters are left at zero.
 */
export class World {
  // In this order each table only refers to the ones before it.
  readonly users: Insertable<DB["users"]>[] = [];
  readonly posts: Insertable<DB["posts"]>[] = [];
  readonly media: Insertable<DB["media"]>[] = [];
  readonly postPeople: Insertable<DB["postPeople"]>[] = [];
  readonly hashtags: Insertable<DB["hashtags"]>[] = [];
  readonly pollVotes: Insertable<DB["pollVotes"]>[] = [];
  readonly likes: Insertable<DB["likes"]>[] = [];
  readonly saves: Insertable<DB["saves"]>[] = [];
  readonly follows: Insertable<DB["follows"]>[] = [];
  readonly lists: Insertable<DB["lists"]>[] = [];
  readonly listMembers: Insertable<DB["listMembers"]>[] = [];
  readonly listFollows: Insertable<DB["listFollows"]>[] = [];
  readonly drafts: Insertable<DB["drafts"]>[] = [];
  readonly notifications: Insertable<DB["notifications"]>[] = [];
  readonly linkCards: Insertable<DB["linkCards"]>[] = [];
  /** Photos and clips of this folder to copy into storage, by key. */
  readonly files = new Map<string, string>();

  private readonly now: number;
  private readonly me: Person;
  private readonly writers = new Map<string, Person>();
  private readonly everyone: Person[] = [];
  private readonly followers = new Map<string, Set<Person>>();
  /** Posts and replies that are out and not deleted. */
  private readonly out: Post[] = [];
  private readonly named = new Map<string, Post>();
  private readonly told = new Set<string>();

  constructor(now: number) {
    this.now = now;
    this.addPeople();
    this.me = this.writer(ME);
    this.addFollows();
    this.addWritten();
    this.addReposts();
    this.addReactions();
    this.addLists();
    this.addDrafts();
    this.addLinkCards();
  }

  private writer(handle: string) {
    const person = this.writers.get(handle);
    if (!person) throw new Error(`Nobody in sample/people.ts is called ${handle}`);
    return person;
  }

  private post(name: string) {
    const post = this.named.get(name);
    if (!post) throw new Error(`No post in sample/posts.ts that is out by then is called ${name}`);
    return post;
  }

  /** Its key is the same every time, so `vp run db` can put it back in a folder that lost it. */
  private keepFile(file: string) {
    const from = path.join(import.meta.dirname, file);
    const uses = this.files.values().filter((known) => known === from);
    const name = createHash("sha1").update(`${file} ${uses.toArray().length}`).digest("hex");
    const key = `${name}${path.extname(file)}`;
    this.files.set(key, from);
    return key;
  }

  private keepPhoto(name: PhotoName) {
    return this.keepFile(`photos/${PHOTOS[name][0]}`);
  }

  private addPeople() {
    for (const { handle, avatar, banner, months, known, ...about } of PEOPLE) {
      const person = this.addPerson({
        handle,
        joined: this.now - (months * 30.4 + 7) * DAY,
        known,
      });
      this.writers.set(handle, person);
      this.users.push({
        id: person.id,
        handle,
        ...about,
        avatar: avatar && this.keepFile(`avatars/${avatar}`),
        banner: banner && this.keepPhoto(banner),
        sample: true,
        createdAt: new Date(person.joined),
        notificationsSeenAt: new Date(this.now - (handle === ME ? 4 * HOUR : DAY)),
      });
    }
    for (let index = 0; index < READERS; index++) {
      const first = FIRST_NAMES[index % FIRST_NAMES.length]!;
      // Moves on by one with each round through the first names, so no pair comes twice.
      const round = Math.floor(index / FIRST_NAMES.length);
      const last = LAST_NAMES[(index * 7 + round) % LAST_NAMES.length]!;
      const plain = (name: string) => name.normalize("NFD").replaceAll(/\W/g, "").toLowerCase();
      const styles = [
        `${plain(first)}${plain(last)}`,
        `${plain(first)}_${index + 60}`,
        `${plain(last)}${plain(first)[0]}${index}`,
      ];
      const handle = styles[index % styles.length]!.slice(0, 15);
      const person = this.addPerson({
        handle,
        joined: this.now - between(20, 600) * DAY,
        known: 1,
      });
      this.users.push({
        id: person.id,
        handle,
        name: `${first} ${last}`,
        sample: true,
        createdAt: new Date(person.joined),
      });
    }
  }

  private addPerson(about: Omit<Person, "id">): Person {
    // The same id every time, so that you stay signed in after a reset.
    const hash = createHash("sha256").update(`sample ${about.handle}`).digest("hex");
    const person = { id: hash.slice(0, 16), ...about };
    this.everyone.push(person);
    this.followers.set(person.id, new Set());
    return person;
  }

  private addFollows() {
    for (const [handle, time] of Object.entries(NEW_FOLLOWERS))
      this.follow(this.writer(handle), this.me, this.now - span(time));
    for (const handle of FOLLOWED_BY_ME) this.follow(this.me, this.writer(handle));
    const writers = [...this.writers.values()];
    for (const follower of this.everyone) {
      if (follower === this.me) continue;
      const followed = this.writers.has(follower.handle)
        ? writers.filter(({ known }) => random() < 0.15 + known * 0.05)
        : draw(writers, between(3, 22), ({ known }) => known ** 2);
      for (const person of followed) this.follow(follower, person);
    }
  }

  private follow(follower: Person, followed: Person, at?: number) {
    const followers = this.followers.get(followed.id)!;
    if (follower === followed || followers.has(follower)) return;
    followers.add(follower);
    const since = at ?? between(Math.max(follower.joined, followed.joined), this.now - 5 * DAY);
    this.follows.push({
      followerId: follower.id,
      followedId: followed.id,
      createdAt: new Date(since),
    });
    if (this.writers.has(followed.handle)) this.tell(followed, "follow", follower, null, since);
  }

  private addWritten() {
    const all = Object.entries(POSTS).flatMap(([handle, list]) => {
      const author = this.writer(handle);
      const items = list.map((item) => (typeof item === "string" ? { text: item } : item));
      const untimed = items.filter((item) => !("ago" in item || "in" in item)).length;
      const spread = Array.from({ length: untimed - 1 }, () => -between(0.4, 60) * DAY)
        .toSorted((a, b) => a - b)
        .concat(between(0.1, 40) * DAY);
      return items.map((item) => ({
        author,
        item,
        due: this.now + (dueIn(item) ?? spread.shift()!),
      }));
    });
    // Oldest first, so that what someone quotes is already there.
    for (const { author, item, due } of all.toSorted((a, b) => a.due - b.due))
      if ("deleted" in item) this.addDeletion(author, item, due);
      else this.addPost(author, item, due);
  }

  /** `waited` before it was due, but never before its author joined or after now. */
  private writtenAt(author: Person, due: number, waited: number) {
    return Math.min(Math.max(due - waited, author.joined + HOUR), this.now - MINUTE);
  }

  private addDeletion(author: Person, { deleted }: Pick<SampleDeletion, "deleted">, due: number) {
    this.posts.push({
      ...this.deletionTimes(this.writtenAt(author, due, usualWait()), due, deleted),
      authorId: author.id,
      kind: "post",
    });
  }

  private deletionTimes(written: number, due: number, deleted: SampleDeletion["deleted"]) {
    const at = deleted === "live" ? between(due, this.now) : between(written, due);
    return {
      id: idAt(written),
      writtenAt: new Date(written),
      dueAt: new Date(due),
      publishedAt: new Date(due),
      deletedAt: new Date(at),
    };
  }

  private addPost(author: Person, sample: SamplePost, due: number) {
    const written = this.writtenAt(author, due, sample.waited ? span(sample.waited) : usualWait());
    const id = idAt(written);
    const at = due + random() * 900;
    const isOut = due <= this.now;
    const quoted = sample.quote ? this.post(sample.quote) : null;
    const keep = (media: Omit<StoredMedia, "id">) => this.addMedia(author, id, media, written);
    const media = (sample.photos ?? []).map((name) => keep(this.photo(name)));
    if (sample.clip) media.push(keep(this.clip(sample.clip)));
    const minutes = sample.poll ? span(sample.poll.open) / MINUTE : 0;
    const closes = sample.poll && isOut ? at + minutes * MINUTE : null;
    const parts = [sample.text].flat().map((text, index): StoredPart => ({
      text,
      media: index === 0 ? media : [],
      poll: sample.poll && index === 0 ? { options: sample.poll.options, minutes } : null,
      link: [...valuesOf("url", text)].at(-1) ?? null,
    }));
    const usualLikes = author.known * 8 * Math.exp(between(-1, 0.8));
    const likes = Math.round(sample.likes ?? usualLikes);
    this.posts.push({
      id,
      authorId: author.id,
      kind: "post",
      parts: toJson(parts),
      quoteId: quoted?.id ?? null,
      replyPolicy: sample.replyPolicy,
      sensitive: sample.sensitive,
      writtenAt: new Date(written),
      dueAt: new Date(due),
      publishedAt: isOut ? new Date(at) : null,
      pollClosesAt: closes === null ? null : new Date(closes),
      pollAnnounced: closes !== null && closes <= this.now,
      views: isOut ? Math.round(likes * between(9, 28) + between(20, 200)) : 0,
      hasMedia: media.length > 0,
    });

    const text = parts.map((part) => part.text).join("\n");
    const mentioned = [...valuesOf("mention", text)].map((handle) => this.writer(handle));
    const tagged = (sample.tagged ?? []).map((handle) => this.writer(handle));
    for (const { id: userId } of mentioned)
      this.postPeople.push({ postId: id, userId, how: "mention" });
    for (const { id: userId } of tagged) this.postPeople.push({ postId: id, userId, how: "tag" });
    if (!isOut) return;

    for (const tag of valuesOf("hashtag", text))
      this.hashtags.push({
        tag: tag.toLowerCase(),
        shownAs: tag,
        postId: id,
        authorId: author.id,
        publishedAt: new Date(at),
      });
    if (quoted) this.tell(quoted.author, "quote", author, id, at);
    for (const person of mentioned) this.tell(person, "mention", author, id, at);
    for (const person of tagged) this.tell(person, "tag", author, id, at);
    this.tell(author, "published", null, id, at);

    const post = { id, author, at, isReply: false, likes, mine: sample.mine };
    this.out.push(post);
    if (sample.id) this.named.set(sample.id, post);
    if (sample.pinned) this.users.find((user) => user.id === author.id)!.pinnedPostId = id;
    if (sample.replies) this.addReplies(post, sample.replies);
    if (sample.poll) this.addVotes(post, sample.poll, closes!);
  }

  private photo(name: PhotoName) {
    const [, width, height, color, alt] = PHOTOS[name];
    const key = this.keepPhoto(name);
    return {
      kind: "image" as const,
      key,
      smallKey: null,
      width,
      height,
      seconds: null,
      color,
      alt,
    };
  }

  private clip(name: ClipName) {
    const [file, width, height, seconds, color, alt] = CLIPS[name];
    const [key, smallKey] = [this.keepFile(`clips/${file}`), this.keepFile(`clips/${name}.jpg`)];
    const kind = file.endsWith(".gif") ? ("gif" as const) : ("video" as const);
    return { kind, key, smallKey, width, height, seconds, color, alt };
  }

  private addMedia(
    { id: ownerId }: Person,
    postId: string,
    { alt, ...file }: Omit<StoredMedia, "id">,
    written: number,
  ): StoredMedia {
    const id = idAt(written);
    this.media.push({
      ...file,
      id,
      ownerId,
      postId,
      type: typeOf(file.key)!,
      bytes: statSync(this.files.get(file.key)!).size,
      createdAt: new Date(written),
    });
    return { id, ...file, alt };
  }

  private addReplies(root: Post, block: string) {
    const lines = [...block.matchAll(/^( *)(\w+)(?: (\d+[mhd]))?: (.+)$/gm)];
    // Most answers come soon, and in the order they are listed.
    const window = Math.min(this.now - root.at, 30 * HOUR);
    const moments = lines.map(() => random() ** 2 * window).toSorted((a, b) => a - b);
    const above = [{ indent: -1, id: root.id, author: root.author }];
    for (const [index, [, spaces = "", handle = "", time, text = ""]] of lines.entries()) {
      const author = this.writer(handle);
      const at = time ? this.now - span(time) : root.at + moments[index]!;
      const indent = spaces.length;
      while (above.at(-1)!.indent >= indent) above.pop();
      const parent = above.at(-1)!;
      const id = idAt(at);
      const isDeleted = text === DELETED;
      const likes = Math.floor(random() ** 3 * 24);
      const part: StoredPart = { text, media: [], poll: null, link: null };
      this.posts.push({
        id,
        authorId: author.id,
        kind: "reply",
        parts: toJson(isDeleted ? [] : [part]),
        parentId: parent.id,
        rootId: root.id,
        writtenAt: new Date(at),
        dueAt: new Date(at),
        publishedAt: new Date(at),
        deletedAt: isDeleted ? new Date(this.now) : null,
        views: isDeleted ? 0 : Math.round(likes * between(5, 12) + between(5, 40)),
      });
      above.push({ indent, id, author });
      if (isDeleted) continue;
      this.tell(parent.author, "reply", author, id, at);
      this.out.push({ id, author, at, isReply: true, likes, mine: undefined });
    }
  }

  private addVotes(post: Post, poll: NonNullable<SamplePost["poll"]>, closes: number) {
    const until = Math.min(closes, this.now);
    const vote = (person: Person, choice: number) => {
      this.pollVotes.push({
        postId: post.id,
        userId: person.id,
        choice,
        createdAt: new Date(between(post.at, until)),
      });
      if (closes <= this.now) this.tell(person, "poll", post.author, post.id, closes);
    };
    const voters = draw(
      this.everyone.filter((person) => person !== post.author && person !== this.me),
      this.everyone.length,
    );
    for (const [choice, votes] of poll.votes.entries())
      for (let count = 0; count < votes; count++)
        vote(choice === poll.mine && count === 0 ? this.me : voters.pop()!, choice);
    if (closes <= this.now) this.tell(post.author, "poll", null, post.id, closes);
  }

  private addReposts() {
    for (const { by, of, waited, deleted, ...when } of REPOSTS) {
      const author = this.writer(by);
      const due = this.now + dueIn(when)!;
      this.addRepost(author, this.post(of), due, span(waited), deleted);
    }
    // Good posts are repeated more. It takes at least a week, so what is newer has none yet.
    const old = this.out.filter((post) => !post.isReply && post.at < this.now - 8 * DAY);
    const repeated = [
      ...draw(old, 45, ({ likes }) => likes),
      ...draw(old, 25, ({ likes }) => likes),
    ];
    for (const [index, original] of repeated.entries()) {
      const isWaiting = index % 8 === 0;
      const author = draw(this.writers.values(), 1)[0]!;
      const written = between(original.at, this.now - 7 * DAY);
      const due = isWaiting
        ? this.now + between(0.1, 30) * DAY
        : between(written + 7 * DAY, this.now);
      this.addRepost(author, original, due, due - written);
    }
  }

  private readonly reposted = new Set<string>();
  private addRepost(
    author: Person,
    original: Post,
    due: number,
    waited: number,
    deleted?: SampleDeletion["deleted"],
  ) {
    const pair = `${author.id} ${original.id}`;
    if (author === original.author || this.reposted.has(pair)) return;
    this.reposted.add(pair);
    const written = this.writtenAt(author, due, waited);
    const repost = { authorId: author.id, kind: "repost" as const, repostOfId: original.id };
    if (deleted) {
      this.posts.push({ ...repost, ...this.deletionTimes(written, due, deleted) });
      return;
    }
    const isOut = due <= this.now;
    this.posts.push({
      ...repost,
      id: idAt(written),
      writtenAt: new Date(written),
      dueAt: new Date(due),
      publishedAt: isOut ? new Date(due) : null,
    });
    if (!isOut) return;
    this.tell(original.author, "repost", author, original.id, due);
    this.tell(author, "published", author, original.id, due);
  }

  private addReactions() {
    for (const { id: postId, author, at, likes, mine } of this.out) {
      const crowd = this.drawFans(author, likes);
      if (mine === "liked" && !crowd.includes(this.me)) crowd.push(this.me);
      const window = Math.min(this.now - at, 6 * DAY);
      const soon = () => at + random() ** 2 * window;
      for (const person of crowd) {
        const when = soon();
        this.likes.push({ postId, userId: person.id, createdAt: new Date(when) });
        // Nobody scrolls back further, and older ones would double the time this takes.
        if (when > this.now - 14 * DAY) this.tell(author, "like", person, postId, when);
      }
      const keepers = draw(crowd, crowd.length * between(0, 0.15));
      if (mine === "saved" && !keepers.includes(this.me)) keepers.push(this.me);
      for (const { id: userId } of keepers)
        this.saves.push({ postId, userId, createdAt: new Date(soon()) });
    }
  }

  /**
   * Who likes a post. Those who write like about one in six by people they follow, more often when it
   * is a good one or when they are followed back, and seldom anyone else's. Readers do the rest. The
   * first person's friends are kinder, because readers have no photo to show in notifications.
   */
  private drawFans(author: Person, likes: number) {
    const followers = this.followers.get(author.id)!;
    const usual = Math.sqrt(likes / 120) / (author === this.me ? 3 : 8);
    const fans = [...this.writers.values()].filter((person) => {
      if (person === author) return false;
      const areFriends = followers.has(person) && this.followers.get(person.id)!.has(author);
      return random() < usual * (areFriends ? 2 : followers.has(person) ? 1 : 0.2);
    });
    const readers = this.everyone.filter(({ handle }) => !this.writers.has(handle));
    const rest = draw(readers, likes - fans.length, (person) => (followers.has(person) ? 8 : 1));
    return [...fans, ...rest].slice(0, likes);
  }

  /** The database tells someone once about one post and one person, for the first of these reasons. */
  private tell(
    to: Person,
    kind: Notification["kind"],
    actor: Person | null,
    postId: string | null,
    at: number,
  ) {
    const once = `${to.id} ${actor?.id} ${postId} ${kind === "like" || kind === "repost" ? kind : ""}`;
    if ((to === actor && kind !== "published") || this.told.has(once)) return;
    this.told.add(once);
    this.notifications.push({
      id: idAt(at),
      userId: to.id,
      kind,
      actorId: actor?.id ?? null,
      postId,
      createdAt: new Date(at),
    });
  }

  private addLists() {
    for (const { owner, name, description, private: isPrivate, members, followers } of LISTS) {
      const ownerId = this.writer(owner).id;
      const created = this.now - between(40, 120) * DAY;
      const listId = idAt(created);
      const createdAt = new Date(created);
      this.lists.push({ id: listId, ownerId, name, description, private: isPrivate, createdAt });
      for (const handle of members.split(" "))
        this.listMembers.push({ listId, userId: this.writer(handle).id, createdAt });
      // Someone's own lists are kept from the start.
      for (const handle of `${owner} ${followers}`.trim().split(" "))
        this.listFollows.push({
          listId,
          userId: this.writer(handle).id,
          createdAt,
          pinnedAt: handle === ME && !isPrivate ? createdAt : null,
        });
    }
  }

  private addDrafts() {
    for (const [index, text] of DRAFTS.entries()) {
      const updated = this.now - (index + 1) * 26 * HOUR;
      const body: DraftBody = {
        parts: [{ text, media: [], poll: null }],
        dueAt: null,
        quoteId: null,
        replyPolicy: "everyone",
        sensitive: false,
        tagged: [],
      };
      this.drafts.push({
        id: idAt(updated),
        userId: this.me.id,
        body: toJson(body),
        updatedAt: new Date(updated),
      });
    }
  }

  private addLinkCards() {
    for (const [url, link] of Object.entries(LINKS)) {
      const card: LinkCard | null = link && {
        url,
        site: link.site,
        title: link.title,
        description: link.description,
        image: link.photo ? mediaUrl(this.keepPhoto(link.photo)) : null,
      };
      this.linkCards.push({ url, card: card && toJson(card) });
    }
  }
}

/** Later ones sort after earlier ones, as they do in the app. */
const idAt = (at: number) => newId(Math.floor(at));

/** Milliseconds from now, negative for the past. Null when the file leaves it open. */
function dueIn(item: { ago?: string; in?: string }) {
  const time = item.ago ?? item.in;
  if (!time) return null;
  // Minutes are meant exactly. The rest would look odd if they all fell on the same one.
  const exact = span(time) * (time.endsWith("m") ? 1 : between(1, 1.05));
  return item.ago ? -exact : exact;
}

/** Most people leave the date at a month. */
function usualWait() {
  const kind = random();
  if (kind < 0.6) return 31 * DAY;
  if (kind < 0.75) return between(7, 14) * DAY;
  return (kind < 0.92 ? between(35, 90) : between(100, 400)) * DAY;
}

const valuesOf = (wanted: EntityType, text: string) =>
  new Set(parseEntities(text).flatMap(({ type, value }) => (type === wanted ? value : [])));
