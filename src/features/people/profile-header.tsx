import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";

import { useMe } from "#/lib/me.ts";
import { usePendingPerson } from "#/lib/people.ts";
import { profileQuery } from "#/lib/queries.ts";
import { AccountButton } from "#/shell/account-button.tsx";
import { TitleHeader } from "#/shell/page-header.tsx";
import { Avatar } from "#/ui/avatar.tsx";
import { IconButton } from "#/ui/button.tsx";
import { Count, formatCount } from "#/ui/count.tsx";
import { MoreIcon } from "#/ui/icons.tsx";
import { Tabs } from "#/ui/tabs.tsx";

import { FollowButton } from "./follow-button.tsx";
import { FollowsYou } from "./follows-you.tsx";

const TABS = [
  { value: "posts", label: "Posts", to: "/$handle" },
  { value: "replies", label: "Replies", to: "/$handle/replies" },
  { value: "reposts", label: "Reposts", to: "/$handle/reposts" },
  { value: "media", label: "Photos", to: "/$handle/media" },
  { value: "likes", label: "Likes", to: "/$handle/likes" },
] as const;

const numberLink = "hit rounded-[3px] decoration-ink/30 underline-offset-2 hover:underline";

/** Who someone is, and the tabs of what they did. */
export function ProfileHeader({ handle }: { handle: string }) {
  const { data } = useSuspenseQuery(profileQuery(handle));
  const { name, bio, followers, following, relation, waiting } = usePendingPerson(data);
  const { person: me } = useMe();
  const { pathname } = useLocation();
  const isMine = data.id === me?.id;
  const tab = TABS.find(({ to }) => pathname === to.replace("$handle", handle)) ?? TABS[0];

  return (
    <>
      <TitleHeader
        title="Profile"
        back={!isMine}
        end={
          isMine && (
            // On a phone there is no navigation at the side to hold it.
            <span className="tablet:hidden">
              <AccountButton>
                <IconButton label="Your account" className="-mr-2">
                  <MoreIcon />
                </IconButton>
              </AccountButton>
            </span>
          )
        }
      />
      <div className="max-tablet:px-4">
        <div className="flex items-center gap-4 pt-5">
          <Avatar person={data} size={80} />
          <div className="min-w-0 grow">
            <h2 className="line-clamp-2 text-22 font-strong wrap-anywhere max-[359px]:text-18">
              {name}
            </h2>
            <p className="flex items-center gap-2 text-15 text-ink-3">
              @{handle}
              {relation?.followsYou && <FollowsYou />}
            </p>
          </div>
          <FollowButton person={data} />
        </div>
        {bio && <p className="mt-4 text-15 wrap-anywhere whitespace-pre-wrap">{bio}</p>}
        <p className="mt-2 flex flex-wrap gap-x-4 text-14 text-ink-3">
          <Link to="/$handle/following" params={{ handle }} className={numberLink}>
            <span className="font-medium text-ink tabular-nums">{formatCount(following)}</span>{" "}
            following
          </Link>
          <Link to="/$handle/followers" params={{ handle }} className={numberLink}>
            <Count value={followers} className="font-medium text-ink" />{" "}
            {followers === 1 ? "follower" : "followers"}
          </Link>
          {waiting && waiting.count > 0 && (
            <Link to="/scheduled" className={numberLink}>
              <Count value={waiting.count} className="font-medium text-ink" /> scheduled
            </Link>
          )}
        </p>
        <Tabs
          value={tab.value}
          tabs={TABS.filter(({ value }) => value !== "likes" || isMine).map(
            ({ value, label, to }) => ({
              value,
              label,
              link: <Link to={to} params={{ handle }} replace resetScroll={false} />,
            }),
          )}
          className="mt-3 [scrollbar-width:none] overflow-x-auto overflow-y-hidden border-b border-line"
        />
      </div>
    </>
  );
}
