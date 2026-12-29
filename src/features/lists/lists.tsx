import { Link } from "@tanstack/react-router";
import { useRef } from "react";

import { Pages } from "#/features/feed/feed.tsx";
import { cn } from "#/lib/cn.ts";
import { useJoinedLists, useListChanges, useLists } from "#/lib/lists.ts";
import { useMe } from "#/lib/me.ts";
import { plural } from "#/lib/plural.ts";
import type { List } from "#/shared/contract.ts";
import { ask } from "#/ui/ask.ts";
import { Button, IconButton } from "#/ui/button.tsx";
import { Empty } from "#/ui/empty.tsx";
import { Gliding, useSorting } from "#/ui/gliding.tsx";
import { GripIcon, LockIcon, PinIcon, SmallPlusIcon } from "#/ui/icons.tsx";
import { TitleHeader } from "#/ui/page-header.tsx";
import { Tooltip } from "#/ui/tooltip.tsx";

import { listForm } from "./open-dialogs.ts";

export function Lists() {
  const lists = useLists();
  const { order: reorder } = useListChanges();
  const box = useRef<HTMLUListElement>(null);
  const pinned = lists.filter(({ mine }) => mine.pinned).map(({ id }) => id);
  const { order, heldId, gripFor } = useSorting(box, pinned, reorder);
  const inOrder = [
    ...order.flatMap((id) => lists.find((list) => list.id === id) ?? []),
    ...lists.filter(({ mine }) => !mine.pinned),
  ];

  const create = () => listForm.openWithPayload({});
  return (
    <>
      <TitleHeader
        title="Lists"
        back
        end={
          lists.length > 0 && (
            <Button size={32} onClick={create}>
              <SmallPlusIcon className="-ml-1" />
              New list
            </Button>
          )
        }
      />
      {lists.length === 0 && (
        <Empty title="No lists yet" action={{ label: "New list", onClick: create }}>
          A list is a feed of a few people you choose. Pin one and it sits beside your home feed.
        </Empty>
      )}
      <Gliding box={box}>
        <ul ref={box} className="relative pt-2 max-tablet:px-2">
          {inOrder.map((list) => (
            <li
              key={list.id}
              data-key={list.id}
              data-held={list.id === heldId ? "" : undefined}
              className="relative data-held:z-10"
            >
              <ListRow
                list={list}
                grip={pinned.length > 1 && list.mine.pinned && gripFor(list.id)}
              />
            </li>
          ))}
        </ul>
      </Gliding>
      {pinned.length > 0 && (
        <p className="pt-3 text-13 text-ink-3 max-tablet:px-4">
          Pinned lists are beside your home feed, in this order.
        </p>
      )}
      <Pages name="joined" failed="The other lists didn’t load" skeleton={null}>
        <Joined />
      </Pages>
    </>
  );
}

/** Where others put you. Nobody asks first, so there is a way out. */
function Joined() {
  const lists = useJoinedLists();
  const { person: me } = useMe();
  const { setMember } = useListChanges();
  const box = useRef<HTMLUListElement>(null);
  if (lists.length === 0 || !me) return null;
  return (
    <section className="pt-7.5">
      <h2 className="mb-1 text-14 font-strong max-tablet:px-4">Lists you’re in</h2>
      <Gliding box={box}>
        <ul ref={box} className="max-tablet:px-2">
          {lists.map((list) => (
            <li
              key={list.id}
              data-key={list.id}
              className="-mx-2 flex items-center gap-2 rounded-lg pr-2 hover:bg-fill max-tablet:mx-0"
            >
              <Link
                to="/lists/$listId"
                params={{ listId: list.id }}
                className="min-w-0 grow rounded-lg px-2 py-2"
              >
                <span dir="auto" className="block truncate text-left text-15 font-medium">
                  {list.name}
                </span>
                <span className="block truncate text-14 text-ink-2">By {list.owner.name}</span>
              </Link>
              <Button
                size={32}
                aria-label={`Leave ${list.name}`}
                onClick={() =>
                  ask({
                    title: `Leave “${list.name}”?`,
                    body: `${list.owner.name} can’t add you again.`,
                    confirm: "Leave",
                    onConfirm: () => setMember(list, me, false),
                  })
                }
              >
                Leave
              </Button>
            </li>
          ))}
        </ul>
      </Gliding>
    </section>
  );
}

interface ListRowProps {
  list: List;
  /** Pinned ones can change places, once there are two. */
  grip: ReturnType<ReturnType<typeof useSorting>["gripFor"]> | false;
}

function ListRow({ list, grip }: ListRowProps) {
  const { person: me } = useMe();
  const { pin } = useListChanges();
  const { id, name, description, members, mine, owner } = list;
  const about = [owner.id !== me?.id && `By ${owner.name}`, description]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="group/list relative -mx-2 flex items-center gap-1 rounded-lg bg-page transition-shadow duration-160 hover:bg-[color-mix(in_srgb,var(--page),var(--ink)_4%)] in-data-held:shadow-floating max-tablet:mx-0 max-tablet:pr-0.5">
      <Link
        to="/lists/$listId"
        params={{ listId: id }}
        className="flex min-h-13 min-w-0 grow items-center gap-4 rounded-lg px-2 py-2"
      >
        <span className="min-w-0 grow">
          <span className="flex items-center gap-1.5">
            <span dir="auto" className="truncate text-15 font-medium">
              {name}
            </span>
            {list.private && (
              <LockIcon role="img" aria-label="Private" className="shrink-0 text-ink-3" />
            )}
          </span>
          {about && <span className="block truncate text-14 text-ink-2">{about}</span>}
        </span>
        <span className="shrink-0 text-13 text-ink-3 tabular-nums">
          {plural(members, "person", "people")}
        </span>
      </Link>
      {/* Its room is always there, so nothing moves aside when it comes. */}
      <IconButton
        label={`Move ${name}. Use the arrow keys`}
        inert={!grip}
        className="w-7! cursor-grab touch-none text-ink-3 transition-opacity duration-200 inert:opacity-0 in-data-held:cursor-grabbing"
        {...grip}
      >
        <GripIcon />
      </IconButton>
      <Tooltip label={mine.pinned ? "Unpin" : "Pin beside your home feed"}>
        <IconButton
          label={`${mine.pinned ? "Unpin" : "Pin"} ${name}`}
          onClick={() => pin(list, !mine.pinned)}
          className={cn("w-6!", mine.pinned ? "text-ink!" : "text-ink-3")}
        >
          {/* On a phone the room that a finger has around it may not reach past the screen. */}
          <PinIcon filled={mine.pinned} className="max-tablet:translate-x-0.5" />
        </IconButton>
      </Tooltip>
    </div>
  );
}
