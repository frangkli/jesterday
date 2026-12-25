-- Ids are 16 characters from src/shared/id.ts and sort by creation time.
-- Times: `written_at` is when someone pressed Post, `due_at` is the moment they chose, and
-- `published_at` is when it really went out. Nobody else may learn of a post before that.

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- "cafe" finds "café". Nothing else is taken off a word, because people write in every language.
CREATE TEXT SEARCH CONFIGURATION plain (COPY = simple);
ALTER TEXT SEARCH CONFIGURATION plain ALTER MAPPING FOR word, hword, hword_part WITH unaccent, simple;
-- The same for names. Postgres only builds an index on what never changes, which `unaccent` can't promise.
CREATE FUNCTION plain(text) RETURNS text LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
  RETURN lower(unaccent('unaccent', $1));

CREATE TABLE users (
  id text COLLATE "C" PRIMARY KEY,
  handle text NOT NULL,
  name text NOT NULL,
  bio text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  website text NOT NULL DEFAULT '',
  -- For lists, which show it small. `photo` is the whole one, unless this is all there is.
  avatar text,
  photo text,
  banner text,
  pinned_post_id text COLLATE "C",
  followers int NOT NULL DEFAULT 0,
  following int NOT NULL DEFAULT 0,
  posts int NOT NULL DEFAULT 0,
  sample boolean NOT NULL DEFAULT false,
  notifications_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_handle ON users (lower(handle));
CREATE INDEX users_find ON users USING gin (lower(handle) gin_trgm_ops, plain(name) gin_trgm_ops);

-- Our ids are our own. A login only points at them, so another provider is one more row.
CREATE TABLE logins (
  provider text NOT NULL,
  subject text NOT NULL,
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, subject)
);
CREATE INDEX logins_user ON logins (user_id);

-- Posts, replies and reposts share a table, so a feed is one ordered scan.
CREATE TABLE posts (
  id text COLLATE "C" PRIMARY KEY,
  author_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('post', 'reply', 'repost')),
  -- What was written: StoredPart[] in src/server/posts/parts.ts. Never edited, emptied on deletion.
  parts jsonb NOT NULL DEFAULT '[]',
  parent_id text COLLATE "C",
  root_id text COLLATE "C",
  quote_id text COLLATE "C",
  repost_of_id text COLLATE "C" REFERENCES posts ON DELETE CASCADE,
  reply_policy text NOT NULL DEFAULT 'everyone' CHECK (reply_policy IN ('everyone', 'following', 'mentioned')),
  sensitive boolean NOT NULL DEFAULT false,
  -- A reply that whoever started the conversation doesn't want under it. Those who ask still see it.
  hidden_reply boolean NOT NULL DEFAULT false,
  written_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL,
  published_at timestamptz,
  -- Before `published_at`: taken back while waiting. After it: people had already seen it.
  deleted_at timestamptz,
  poll_closes_at timestamptz,
  poll_announced boolean NOT NULL DEFAULT false,
  replies int NOT NULL DEFAULT 0,
  reposts int NOT NULL DEFAULT 0,
  quotes int NOT NULL DEFAULT 0,
  likes int NOT NULL DEFAULT 0,
  saves int NOT NULL DEFAULT 0,
  views int NOT NULL DEFAULT 0,
  -- Filled when it goes out, so search can't find what is still waiting.
  search tsvector,
  has_media boolean NOT NULL DEFAULT false,
  -- Its place in "For you": when it went out, plus 90 minutes each time its likes double. Written
  -- only when that changes, so most likes touch no index.
  hot timestamp GENERATED ALWAYS AS (
    published_at AT TIME ZONE 'UTC' + interval '90 minutes' * floor(log(2, 1 + likes))::float8
  ) STORED,
  CHECK ((kind = 'repost') = (repost_of_id IS NOT NULL)),
  CHECK ((kind = 'reply') = (parent_id IS NOT NULL)),
  CHECK ((kind = 'reply') = (root_id IS NOT NULL))
);
CREATE INDEX posts_due ON posts (due_at, id) WHERE published_at IS NULL;
CREATE INDEX posts_waiting ON posts (author_id, due_at, id) WHERE published_at IS NULL AND deleted_at IS NULL;
CREATE INDEX posts_feed ON posts (published_at DESC, id DESC) INCLUDE (kind, author_id) WHERE published_at IS NOT NULL AND kind <> 'reply';
CREATE INDEX posts_hot ON posts (hot DESC, id DESC) WHERE published_at IS NOT NULL AND kind <> 'reply';
CREATE INDEX posts_author ON posts (author_id, kind, published_at DESC, id DESC) WHERE published_at IS NOT NULL;
CREATE INDEX posts_author_feed ON posts (author_id, published_at DESC, id DESC) WHERE published_at IS NOT NULL AND kind <> 'reply';
CREATE INDEX posts_notes ON posts (author_id, kind, due_at) WHERE published_at IS NOT NULL AND deleted_at IS NOT NULL AND kind <> 'reply';
CREATE INDEX posts_parent ON posts (parent_id, published_at DESC, id DESC) WHERE parent_id IS NOT NULL;
CREATE INDEX posts_root ON posts (root_id) WHERE root_id IS NOT NULL;
CREATE INDEX posts_quote ON posts (quote_id, published_at DESC, id DESC) WHERE quote_id IS NOT NULL;
CREATE INDEX posts_repost ON posts (repost_of_id, published_at DESC, id DESC) WHERE repost_of_id IS NOT NULL;
CREATE UNIQUE INDEX posts_one_repost ON posts (author_id, repost_of_id) WHERE repost_of_id IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX posts_poll ON posts (poll_closes_at) WHERE poll_closes_at IS NOT NULL AND NOT poll_announced;
CREATE INDEX posts_search ON posts USING gin (search);
-- For finding the previews of links that no post shows any more.
CREATE INDEX posts_link ON posts USING gin (jsonb_path_query_array(parts, '$[*].link')) WHERE jsonb_path_exists(parts, '$[*].link ? (@ != null)');

-- Found when it is written, told when it goes out.
CREATE TABLE post_people (
  post_id text COLLATE "C" NOT NULL REFERENCES posts ON DELETE CASCADE,
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  how text NOT NULL CHECK (how IN ('mention', 'tag')),
  PRIMARY KEY (post_id, user_id, how)
);
CREATE INDEX post_people_user ON post_people (user_id);

CREATE TABLE hashtags (
  tag text NOT NULL,
  post_id text COLLATE "C" NOT NULL REFERENCES posts ON DELETE CASCADE,
  author_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  shown_as text NOT NULL,
  published_at timestamptz NOT NULL,
  PRIMARY KEY (tag, post_id)
);
CREATE INDEX hashtags_tag ON hashtags (tag, published_at DESC, post_id DESC);
CREATE INDEX hashtags_recent ON hashtags (published_at DESC);
CREATE INDEX hashtags_post ON hashtags (post_id);

-- An upload belongs to its owner until a post or a draft uses it. Unused ones are cleaned up. A GIF
-- from KLIPY has its addresses there as keys, so many rows can have the same.
CREATE TABLE media (
  id text COLLATE "C" PRIMARY KEY,
  owner_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  post_id text COLLATE "C" REFERENCES posts ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('image', 'gif', 'video')),
  type text NOT NULL,
  -- Random and long, because anyone who has it can open the file.
  key text NOT NULL,
  small_key text,
  bytes int NOT NULL,
  width int NOT NULL,
  height int NOT NULL,
  seconds float8,
  color text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX media_post ON media (post_id) WHERE post_id IS NOT NULL;
CREATE INDEX media_unused ON media (created_at) WHERE post_id IS NULL;
CREATE INDEX media_owner ON media (owner_id);

CREATE TABLE poll_votes (
  post_id text COLLATE "C" NOT NULL REFERENCES posts ON DELETE CASCADE,
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  choice int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE likes (
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  post_id text COLLATE "C" NOT NULL REFERENCES posts ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX likes_post ON likes (post_id, created_at DESC);
CREATE INDEX likes_user ON likes (user_id, created_at DESC, post_id DESC);

CREATE TABLE saves (
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  post_id text COLLATE "C" NOT NULL REFERENCES posts ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX saves_user ON saves (user_id, created_at DESC, post_id DESC);
CREATE INDEX saves_post ON saves (post_id);

CREATE TABLE follows (
  follower_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  followed_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  -- They want to be told when this person posts.
  notified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followed_id),
  CHECK (follower_id <> followed_id)
);
CREATE INDEX follows_followed ON follows (followed_id, created_at DESC);
CREATE INDEX follows_notified ON follows (followed_id) WHERE notified;

CREATE TABLE blocks (
  blocker_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  blocked_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX blocks_blocked ON blocks (blocked_id);

CREATE TABLE mutes (
  muter_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  muted_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (muter_id, muted_id),
  CHECK (muter_id <> muted_id)
);

CREATE TABLE muted_words (
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  word text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, word)
);

-- `root_id` is the post at the top of the conversation, which goes on when that post is gone.
CREATE TABLE muted_conversations (
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  root_id text COLLATE "C" NOT NULL,
  PRIMARY KEY (user_id, root_id)
);

CREATE TABLE hidden_posts (
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  post_id text COLLATE "C" NOT NULL REFERENCES posts ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX hidden_posts_post ON hidden_posts (post_id);

CREATE TABLE lists (
  id text COLLATE "C" PRIMARY KEY,
  owner_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  private boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lists_owner ON lists (owner_id);

CREATE TABLE list_members (
  list_id text COLLATE "C" NOT NULL REFERENCES lists ON DELETE CASCADE,
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (list_id, user_id)
);
CREATE INDEX list_members_user ON list_members (user_id);

-- A list someone keeps: their own from the start, other people's once they follow it.
CREATE TABLE list_follows (
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  list_id text COLLATE "C" NOT NULL REFERENCES lists ON DELETE CASCADE,
  pinned_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, list_id)
);
CREATE INDEX list_follows_list ON list_follows (list_id);

CREATE TABLE notifications (
  id text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('like', 'repost', 'follow', 'reply', 'mention', 'quote', 'tag', 'post', 'published', 'poll')),
  actor_id text COLLATE "C" REFERENCES users ON DELETE CASCADE,
  post_id text COLLATE "C" REFERENCES posts ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Liking, unliking and liking again tells someone once.
  UNIQUE NULLS NOT DISTINCT (user_id, kind, actor_id, post_id)
);
CREATE INDEX notifications_user ON notifications (user_id, created_at DESC, id DESC);
CREATE INDEX notifications_post ON notifications (post_id);

CREATE TABLE drafts (
  id text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  body jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX drafts_user ON drafts (user_id, updated_at DESC);

-- What a page said about itself. `card` is null when it had nothing to show.
CREATE TABLE link_cards (
  url text PRIMARY KEY,
  card jsonb,
  fetched_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reports (
  id text COLLATE "C" PRIMARY KEY,
  reporter_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  post_id text COLLATE "C",
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (reporter_id, user_id, post_id)
);
