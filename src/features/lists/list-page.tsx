import { Link, useNavigate } from "@tanstack/react-router";

import { Feed } from "#/features/feed/feed.tsx";
import { PersonName } from "#/features/people/person-link.tsx";
import { useListChanges, useList } from "#/lib/lists.ts";
import { useMe } from "#/lib/me.ts";
import { feedQuery } from "#/lib/queries.ts";
import type { List } from "#/shared/contract.ts";
import { TitleHeader } from "#/shell/page-header.tsx";
import { Button, IconButton } from "#/ui/button.tsx";
import { Count } from "#/ui/count.tsx";
import { Empty } from "#/ui/empty.tsx";
import { LockIcon, PinIcon } from "#/ui/icons.tsx";
import { StateButton } from "#/ui/state-button.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

import { listForm } from "./open-dialogs.ts";

export function ListPage({ id }: { id: string }) {
  const list = useList(id);
  const { person: me } = useMe();
  const navigate = useNavigate();
  const isMine = list.owner.id === me?.id;
  return (
    <>
      <TitleHeader title={list.name} back end={<ListTools list={list} isMine={isMine} />} />
      <About list={list} isMine={isMine} />
      <Feed
        name={`list:${id}`}
        query={feedQuery(`list:${id}`)}
        empty={
          isMine && list.members === 0 ? (
            <Empty
              title="Nobody in it yet"
              action={{
                label: "Add people",
                onClick: () =>
                  void navigate({ to: "/lists/$listId/members", params: { listId: id } }),
              }}
            >
              Add a few people and their posts show up here as they go out.
            </Empty>
          ) : (
            <Empty title="Nothing here yet">
              Posts by the people in this list show up here as they go out.
            </Empty>
          )
        }
        end="You’re up to date."
      />
    </>
  );
}

function ListTools({ list, isMine }: { list: List; isMine: boolean }) {
  const { pin, follow } = useListChanges();
  const { name, mine } = list;
  return (
    <div className="-mr-0.5 flex items-center gap-1">
      <Tooltip label={mine.pinned ? "Unpin" : "Pin beside your home feed"}>
        <IconButton
          label={`${mine.pinned ? "Unpin" : "Pin"} ${name}`}
          onClick={() => pin(list, !mine.pinned)}
          className={mine.pinned ? "text-ink!" : undefined}
        >
          <PinIcon filled={mine.pinned} />
        </IconButton>
      </Tooltip>
      {isMine ? (
        <Button size={32} onClick={() => listForm.openWithPayload({ list })}>
          Edit
        </Button>
      ) : (
        <StateButton
          isOn={mine.following}
          start="Follow"
          now="Following"
          stop="Unfollow"
          about={name}
          onPress={() => follow(list, !mine.following)}
        />
      )}
    </div>
  );
}

const numberLink = "hit rounded-[3px] decoration-ink/30 underline-offset-2 hover:underline";

/** What it is, whose, and who is in it. */
function About({ list, isMine }: { list: List; isMine: boolean }) {
  const { id: listId, owner, description, members, followers } = list;
  return (
    <div className="border-b border-line pt-4 pb-4 max-tablet:mx-4">
      {description && (
        <p dir="auto" className="mb-1.5 text-15 text-pretty wrap-anywhere">
          {description}
        </p>
      )}
      <p className="flex flex-wrap items-center gap-x-4 text-14 text-ink-3">
        {list.private && (
          <span className="flex items-center gap-1.5">
            <LockIcon /> Only you can see this
          </span>
        )}
        {!isMine && (
          <span>
            By <PersonName person={owner} className="font-medium!" />
          </span>
        )}
        <Link to="/lists/$listId/members" params={{ listId }} className={numberLink}>
          <Count value={members} className="font-medium text-ink" />{" "}
          {members === 1 ? "person" : "people"}
        </Link>
        {/* Its owner follows it too, which goes without saying. */}
        {followers > 1 && (
          <Link to="/lists/$listId/followers" params={{ listId }} className={numberLink}>
            <Count value={followers} className="font-medium text-ink" /> followers
          </Link>
        )}
      </p>
    </div>
  );
}
