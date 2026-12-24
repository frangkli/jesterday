import { type QueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "@tanstack/react-router";

import { load } from "#/lib/load.ts";
import { type Connection, connectionsQuery, profileQuery } from "#/lib/queries.ts";
import { TitleHeader } from "#/shell/page-header.tsx";
import { Empty } from "#/ui/empty.tsx";
import { Tabs } from "#/ui/tabs.tsx";

import { PeopleList } from "./people-list.tsx";

const TABS = [
  { value: "known", label: "Followers you know", to: "/$handle/known" },
  { value: "followers", label: "Followers", to: "/$handle/followers" },
  { value: "following", label: "Following", to: "/$handle/following" },
] as const satisfies { value: Connection; label: string; to: string }[];

export function ConnectionsHeader({ handle }: { handle: string }) {
  const { data: profile } = useSuspenseQuery(profileQuery(handle));
  const { pathname } = useLocation();
  const current = TABS.find(({ value }) => pathname.endsWith(`/${value}`)) ?? TABS[1];
  return (
    <>
      <TitleHeader title={profile.name} back />
      <div className="max-tablet:px-4">
        <Tabs
          value={current.value}
          tabs={TABS.filter(({ value }) => value !== "known" || profile.known.total > 0).map(
            ({ value, label, to }) => ({
              value,
              label,
              link: <Link to={to} params={{ handle }} replace />,
            }),
          )}
          className="[scrollbar-width:none] overflow-x-auto overflow-y-hidden border-b border-line max-[359px]:gap-4!"
        />
      </div>
    </>
  );
}

const EMPTY: Record<Connection, string> = {
  known: "Nobody you follow follows them.",
  followers: "When someone follows this account, they show up here.",
  following: "When this account follows someone, they show up here.",
};

interface LoaderArgs {
  context: { queryClient: QueryClient };
  params: { handle: string };
}

/** The three lists are the same page with other people. */
export const connections = (what: Connection) => ({
  loader: ({ context: { queryClient }, params: { handle } }: LoaderArgs) =>
    load(queryClient.ensureInfiniteQueryData(connectionsQuery(handle, what))),
  component: function Connections() {
    const { handle } = useParams({ from: "/_app/$handle/_people" });
    return (
      <PeopleList
        name={`${handle} ${what}`}
        query={connectionsQuery(handle, what)}
        empty={<Empty title="Nobody yet">{EMPTY[what]}</Empty>}
      />
    );
  },
});
