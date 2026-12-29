-- Who left a list that someone else put them in. They are not put in it again.

-- Both tables that it points at, before anything else and in the order in which deleting an account
-- takes them, or Postgres would end one of the two.
LOCK TABLE users, lists IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE list_leavers (
  list_id text COLLATE "C" NOT NULL REFERENCES lists ON DELETE CASCADE,
  user_id text COLLATE "C" NOT NULL REFERENCES users ON DELETE CASCADE,
  PRIMARY KEY (list_id, user_id)
);
-- For deleting an account.
CREATE INDEX list_leavers_user ON list_leavers (user_id);
