-- What is left to do after a change is saved. In tables, so that a restart forgets none of it.

-- Posts that went out and polls that ended, while people still have to hear of it: those who asked
-- to be told, and those who voted. They can be very many, so they are told slice by slice, in the
-- order of their ids.
CREATE TABLE left_to_tell (
  post_id text COLLATE "C" NOT NULL REFERENCES posts ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('post', 'poll')),
  -- Everyone up to this person has been told.
  told_to text COLLATE "C" NOT NULL DEFAULT '',
  PRIMARY KEY (post_id, kind)
);

-- Files that nothing shows any more, by their key. They are written down in the transaction that
-- lets go of them and deleted after it, which can fail.
CREATE TABLE left_to_delete (
  key text PRIMARY KEY
);

CREATE INDEX follows_to_tell ON follows (followed_id, follower_id) WHERE notified;

-- Whom someone told, for the limits on that, and for deleting their account.
CREATE INDEX notifications_actor ON notifications (actor_id, kind, created_at) WHERE actor_id IS NOT NULL;
-- For deleting an account, which otherwise reads all of these tables.
CREATE INDEX posts_all ON posts (author_id);
CREATE INDEX hashtags_author ON hashtags (author_id);
CREATE INDEX poll_votes_user ON poll_votes (user_id);
CREATE INDEX mutes_muted ON mutes (muted_id);

-- Last, because nobody can read `follows` from here until all of this is saved.
DROP INDEX follows_notified;
