-- The preview of a link belongs to whoever writes it until a post with it is out: see `cardKey` in
-- src/server/posts/parts.ts. The time is new, or a server that still runs would clear them away.
UPDATE link_cards SET url = author_id || ' ' || url, fetched_at = now()
FROM posts waiting, jsonb_path_query(parts, '$[*].link') AS link
WHERE url = link #>> '{}' AND published_at IS NULL AND deleted_at IS NULL AND NOT EXISTS (
  SELECT FROM posts out
  WHERE jsonb_path_query_array(out.parts, '$[*].link') ? url
    AND jsonb_path_exists(out.parts, '$[*].link ? (@ != null)') AND out.published_at IS NOT NULL
);

-- For "Who to follow", and for tags while someone types: the other index can't look for a beginning.
CREATE INDEX users_popular ON users (followers DESC, id);
CREATE INDEX hashtags_start ON hashtags (tag text_pattern_ops);
