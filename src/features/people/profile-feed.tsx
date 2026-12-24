import { useSuspenseQuery } from "@tanstack/react-query";

import { Feed } from "#/features/feed/feed.tsx";
import { useMe } from "#/lib/me.ts";
import { personFeedQuery, profileQuery, type ProfileTab } from "#/lib/queries.ts";
import { Empty } from "#/ui/empty.tsx";

const WORDS: Record<ProfileTab, string> = {
  posts: "posts",
  replies: "replies",
  reposts: "reposts",
  media: "photos",
  likes: "likes",
};

export function ProfileFeed({ handle, tab }: { handle: string; tab: ProfileTab }) {
  const { data: profile } = useSuspenseQuery(profileQuery(handle));
  const { person: me } = useMe();
  return (
    <Feed
      name={`${handle} ${tab}`}
      query={personFeedQuery(handle, tab)}
      empty={
        <Empty title={`No ${WORDS[tab]} yet`}>
          {profile.id === me?.id
            ? "They’ll show up here once you have some."
            : `${profile.name} hasn’t got any.`}
        </Empty>
      }
    />
  );
}
