import { useRouter } from "@tanstack/react-router";

import { listPicker } from "#/features/lists/open-dialogs.ts";
import { askReason } from "#/features/report/ask-reason.ts";
import { copyLink } from "#/lib/copy-link.ts";
import { useMe } from "#/lib/me.ts";
import { useBlock, useMute, usePendingPerson, useReportPerson } from "#/lib/people.ts";
import type { PersonCard } from "#/shared/contract.ts";
import { ask } from "#/ui/ask.ts";
import { BlockIcon, FlagIcon, LinkIcon, ListsIcon, MuteIcon } from "#/ui/icons.tsx";
import { MenuItem, MenuSeparator, SharedMenu } from "#/ui/menu.tsx";
import { toast } from "#/ui/toast.ts";

import { personMenu } from "./person-menu.tsx";

/** What you can do about someone, once for the whole page. */
export function PersonMenus() {
  return (
    <SharedMenu handle={personMenu} align="end">
      {(person) => person && <PersonItems person={person} />}
    </SharedMenu>
  );
}

function PersonItems({ person: opened }: { person: PersonCard }) {
  const person = usePendingPerson(opened);
  const { person: me } = useMe();
  const router = useRouter();
  const mute = useMute();
  const block = useBlock();
  const report = useReportPerson();
  const { id, name, handle, relation } = person;
  const isMine = id === me?.id;
  return (
    <>
      <MenuItem
        icon={<LinkIcon />}
        onClick={() =>
          void copyLink(router.buildLocation({ to: "/$handle", params: { handle } }).href)
        }
      >
        Copy link
      </MenuItem>
      {me && !relation?.blockedBy && !relation?.blocking && (
        <MenuItem icon={<ListsIcon />} onClick={() => listPicker.openWithPayload(person)}>
          Add to lists
        </MenuItem>
      )}
      {me && !isMine && relation && (
        <>
          <MenuSeparator />
          <MenuItem
            icon={<MuteIcon />}
            onClick={() =>
              mute(person, !relation.muting, () =>
                toast(`${relation.muting ? "Unmuted" : "Muted"} ${name}`, {
                  label: "Undo",
                  onClick: () => mute(person, relation.muting),
                }),
              )
            }
          >
            {relation.muting ? "Unmute" : "Mute"} @{handle}
          </MenuItem>
          {relation.blocking ? (
            <MenuItem
              icon={<BlockIcon />}
              onClick={() => block(person, false, () => toast(`Unblocked ${name}`))}
            >
              Unblock @{handle}
            </MenuItem>
          ) : (
            <MenuItem
              icon={<BlockIcon />}
              danger
              onClick={() =>
                ask({
                  title: `Block ${name}?`,
                  body: "Neither of you will see the other’s posts, and you stop following each other. They can tell when they open your profile.",
                  confirm: "Block",
                  onConfirm: () => block(person, true, () => toast(`Blocked ${name}`)),
                })
              }
            >
              Block @{handle}
            </MenuItem>
          )}
          <MenuItem
            icon={<FlagIcon />}
            danger
            onClick={() =>
              askReason({
                about: `${name}’s profile`,
                send: (reason) => report(id, reason, () => toast("Thanks for telling us")),
              })
            }
          >
            Report @{handle}
          </MenuItem>
        </>
      )}
    </>
  );
}
