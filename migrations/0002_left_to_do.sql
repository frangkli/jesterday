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
DROP INDEX follows_notified;
