-- What is left to do after a change is saved. In tables, so that a restart forgets none of it.

-- Everything that changes below, before any of it. People who follow, like and post meanwhile wait for
-- this. If this also waited for them, Postgres would end one of the two. Reading goes on.
LOCK TABLE follows, posts, hashtags, poll_votes, mutes, notifications IN EXCLUSIVE MODE;

-- Posts that went out and polls that ended, while people still have to hear of it: those who asked
-- to be told, and those who voted. They can be very many, so they are told slice by slice, in the
-- order of their ids.
CREATE TABLE left_to_tell (
  post_id text COLLATE "C" NOT NULL REFERENCES posts ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('post', 'poll')),
  -- Everyone up to this person has been told.
  told_to text COLLATE "C" NOT NULL DEFAULT '',
  -- Those who were told the moment it went out, because it names or quotes them.
  named text[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (post_id, kind)
);
-- Finds what is next. Without it Postgres reads all posts for that, whenever many are left.
CREATE INDEX left_to_tell_next ON left_to_tell (told_to);

-- Files that nothing shows any more, by their key. They are written down in the transaction that
-- lets go of them and deleted after it, which can fail.
CREATE TABLE left_to_delete (
  key text PRIMARY KEY
);

-- `follows_notified` is of no use any more. Drop it in a later migration that does nothing else with
-- `follows`: that has to wait for everyone who reads it, and some of them would wait for this one.
CREATE INDEX follows_to_tell ON follows (followed_id, follower_id) WHERE notified;

-- Whom someone told, for the limits on that, and for deleting their account.
CREATE INDEX notifications_actor ON notifications (actor_id, kind, created_at) WHERE actor_id IS NOT NULL;
-- For deleting an account, which otherwise reads all of these tables.
CREATE INDEX posts_all ON posts (author_id);
CREATE INDEX hashtags_author ON hashtags (author_id);
CREATE INDEX poll_votes_user ON poll_votes (user_id);
CREATE INDEX mutes_muted ON mutes (muted_id);
