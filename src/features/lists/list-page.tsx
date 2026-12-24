import { useSuspenseQuery } from "@tanstack/react-query";

import { Feed } from "#/features/feed/feed.tsx";
import { feedQuery, listQuery } from "#/lib/queries.ts";
import { TitleHeader } from "#/shell/page-header.tsx";
import { Empty } from "#/ui/empty.tsx";

export function ListPage({ id }: { id: string }) {
  const { data: list } = useSuspenseQuery(listQuery(id));
  return (
    <>
      <TitleHeader title={list.name} back />
      <Feed
        name={`list:${id}`}
        query={feedQuery(`list:${id}`)}
        empty={
          <Empty title="Nothing here yet">
            Posts by the people in this list show up here as they go out.
          </Empty>
        }
        end="You’re up to date."
      />
    </>
  );
}
