import { useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { listPicker } from "#/features/lists/open-dialogs.ts";
import { copyLink } from "#/lib/copy-link.ts";
import { useMe } from "#/lib/me.ts";
import { useBlock, useMute, usePendingPerson, useReportPerson } from "#/lib/people.ts";
import type { PersonCard } from "#/shared/contract.ts";
import { Confirm } from "#/ui/dialog.tsx";
import { BlockIcon, FlagIcon, LinkIcon, ListsIcon, MuteIcon } from "#/ui/icons.tsx";
import { MenuItem, MenuSeparator, SharedMenu } from "#/ui/menu.tsx";
import { createDialog, SharedDialog } from "#/ui/shared-dialog.tsx";
import { toast } from "#/ui/toast.ts";

import { personMenu } from "./person-menu.tsx";
import { ReportForm } from "./report-form.tsx";

const reportDialog = createDialog<PersonCard>();

/** What you can do about someone, once for the whole page. */
export function PersonMenus() {
  const [blocking, setBlocking] = useState<PersonCard | null>(null);
  const [asking, setAsking] = useState(false);
  const block = useBlock();
  const report = useReportPerson();
  return (
    <>
      <SharedMenu handle={personMenu} align="end">
        {(person) =>
          person && (
            <PersonItems
              person={person}
              onBlock={() => {
                setBlocking(person);
                setAsking(true);
              }}
            />
          )
        }
      </SharedMenu>
      <Confirm
        open={asking}
        onOpenChange={setAsking}
        title={`Block ${blocking?.name}?`}
        body="Neither of you will see the other’s posts, and you stop following each other. They can tell when they open your profile."
        confirm="Block"
        onConfirm={() =>
          blocking && block(blocking, true, () => toast(`Blocked ${blocking.name}`))
        }
      />
      <SharedDialog handle={reportDialog} title="Report">
        {(person, close) => (
          <ReportForm
            about={person.name}
            onReport={(reason) => {
              report(person.id, reason, () => toast("Thanks for telling us"));
              close();
            }}
          />
        )}
      </SharedDialog>
    </>
  );
}

function PersonItems({ person: opened, onBlock }: { person: PersonCard; onBlock: () => void }) {
  const person = usePendingPerson(opened);
  const { person: me } = useMe();
  const router = useRouter();
  const mute = useMute();
  const block = useBlock();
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
            <MenuItem icon={<BlockIcon />} danger onClick={onBlock}>
              Block @{handle}
            </MenuItem>
          )}
          <MenuItem
            icon={<FlagIcon />}
            danger
            onClick={() => reportDialog.openWithPayload(person)}
          >
            Report @{handle}
          </MenuItem>
        </>
      )}
    </>
  );
}
