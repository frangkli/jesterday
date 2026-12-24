import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { Feed } from "#/features/feed/feed.tsx";
import { formatDay } from "#/lib/dates.ts";
import { useMe } from "#/lib/me.ts";
import { isApart, useBlock, usePendingPerson } from "#/lib/people.ts";
import { personFeedQuery, profileQuery, type ProfileTab, scheduledQuery } from "#/lib/queries.ts";
import type { Profile } from "#/shared/contract.ts";
import { useClock } from "#/state/clock.ts";
import { useCompose } from "#/state/compose.tsx";
import { Empty } from "#/ui/empty.tsx";

import { MediaTiles } from "./media-tiles.tsx";

export function ProfileFeed({ handle, tab }: { handle: string; tab: ProfileTab }) {
  const { data } = useSuspenseQuery(profileQuery(handle));
  const profile = usePendingPerson(data);
  const { person: me } = useMe();
  if (isApart(profile)) return <Apart profile={profile} />;
  const list = {
    name: `${handle} ${tab}`,
    query: personFeedQuery(handle, tab),
    empty:
      profile.id === me?.id ? <OwnEmpty tab={tab} /> : <TheirEmpty name={profile.name} tab={tab} />,
  };
  return tab === "media" ? <MediaTiles {...list} /> : <Feed {...list} />;
}

function Apart({ profile }: { profile: Profile }) {
  const { name, relation } = profile;
  const block = useBlock();
  if (relation?.blocking)
    return (
      <Empty
        title={`You blocked ${name}`}
        action={{ label: "Unblock", onClick: () => block(profile, false) }}
      >
        Neither of you sees the other’s posts. They won’t hear about it if you unblock them.
      </Empty>
    );
  return <Empty title={`${name} blocked you`}>You can’t see their posts or follow them.</Empty>;
}

const THEIRS: Record<ProfileTab, [title: string, words: (name: string) => string]> = {
  posts: [
    "No posts yet",
    (name) =>
      `Everything here takes at least a week to go out. Follow ${name} so you don’t miss the first one.`,
  ],
  replies: ["No replies yet", (name) => `When ${name} answers someone, it shows up here.`],
  reposts: ["No reposts yet", (name) => `When ${name} reposts something, it shows up here.`],
  media: ["No photos or videos yet", (name) => `When ${name} posts some, they show up here.`],
  // Only for yourself.
  likes: ["No likes yet", () => ""],
};

function TheirEmpty({ name, tab }: { name: string; tab: ProfileTab }) {
  const [title, words] = THEIRS[tab];
  return <Empty title={title}>{words(name)}</Empty>;
}

const OWN: Record<Exclude<ProfileTab, "posts">, [title: string, words: string]> = {
  replies: ["No replies yet", "Replies don’t wait. Answer someone and it’s here at once."],
  reposts: ["No reposts yet", "They wait like posts do, and show up here on the day they go out."],
  media: ["No photos or videos yet", "They show up here on the day their post goes out."],
  likes: ["No likes yet", "Every post you like is kept here. Only you can see this."],
};

function OwnEmpty({ tab }: { tab: ProfileTab }) {
  if (tab === "posts") return <FirstPost />;
  const [title, words] = OWN[tab];
  return <Empty title={title}>{words}</Empty>;
}

/** The first weeks, when everything someone wrote is still on its way. */
function FirstPost() {
  const { data: scheduled } = useSuspenseQuery(scheduledQuery);
  const clock = useClock();
  const compose = useCompose();
  const navigate = useNavigate();
  const first = scheduled.find(({ what }) => what === "post");
  if (!first)
    return (
      <Empty
        title="Nothing on its way"
        action={{ label: "New post", onClick: () => compose.open() }}
      >
        What you write now goes out a month from now, unless you choose another day.
      </Empty>
    );
  return (
    <Empty
      title={`Your first post arrives on ${formatDay(new Date(first.dueAt), clock)}`}
      action={{ label: "See what’s waiting", onClick: () => void navigate({ to: "/scheduled" }) }}
    >
      Until then nobody can tell that it exists.
    </Empty>
  );
}
