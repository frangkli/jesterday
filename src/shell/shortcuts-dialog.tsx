import { Dialog } from "@base-ui/react/dialog";
import { useRef } from "react";

import { cn } from "#/lib/cn.ts";
import { MOD } from "#/lib/keys.ts";
import { useCompose } from "#/state/compose.tsx";
import { IconButton } from "#/ui/button.tsx";
import { backdropClass, dialogClass } from "#/ui/dialog.tsx";
import { CloseIcon } from "#/ui/icons.tsx";
import { Kbd } from "#/ui/kbd.tsx";

/** The list of keys that shortcuts.tsx, the photo viewer and the composer listen to. */
const COLUMNS: { title: string; keys: [label: string, ...keys: string[]][] }[][] = [
  [
    {
      title: "In a feed",
      keys: [
        ["Next post", "J"],
        ["Previous post", "K"],
        ["Open", "↵"],
        ["Open the photo", "O"],
        ["Reply", "R"],
        ["Repost", "T"],
        ["Like", "L"],
        ["Save", "S", "or", "B"],
        ["Show new posts", "."],
      ],
    },
    {
      title: "In an open photo",
      keys: [
        ["Next and previous", "←", "→"],
        ["Closer and back", "+", "−"],
      ],
    },
  ],
  [
    {
      title: "Anywhere",
      keys: [
        ["New post", "N"],
        ["Search", "/"],
        ["Back", "Esc"],
        ["This list", "?"],
      ],
    },
    {
      title: "Go to",
      keys: [
        ["Home", "G", "H"],
        ["Following", "G", "F"],
        ["Explore", "G", "E"],
        ["Notifications", "G", "N"],
        ["Scheduled", "G", "T"],
        ["Saved", "G", "B"],
        ["Lists", "G", "I"],
        ["Profile", "G", "P"],
        ["Settings", "G", "S"],
      ],
    },
  ],
  [
    {
      title: "While writing",
      keys: [
        ["Post", MOD, "↵"],
        ["Change the date", MOD, "."],
        ["Move by day or week", "←", "↑", "↓", "→"],
        ["Move by month", "PgUp", "PgDn"],
      ],
    },
  ],
];

export function ShortcutsDialog() {
  const { shortcutsOpen, setShortcutsOpen } = useCompose();
  const popup = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Root open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdropClass} />
        <Dialog.Viewport className="fixed inset-0 z-30 grid place-items-center p-4">
          <Dialog.Popup
            initialFocus={popup}
            ref={popup}
            className={cn(
              dialogClass,
              "flex max-h-full w-full max-w-96 flex-col tablet:max-w-172 desk:max-w-236",
            )}
          >
            <div className="flex h-12 shrink-0 items-center justify-between pr-1.5 pl-5">
              <Dialog.Title className="text-15 font-strong">Keyboard shortcuts</Dialog.Title>
              <Dialog.Close
                render={
                  <IconButton label="Close">
                    <CloseIcon />
                  </IconButton>
                }
              />
            </div>
            <div className="grid gap-x-10 overflow-y-auto overscroll-contain px-5 pb-4 tablet:grid-cols-2 desk:grid-cols-3">
              {COLUMNS.map((groups) => (
                <div key={groups[0]?.title}>
                  {groups.map(({ title, keys }) => (
                    <section key={title} className="pt-3 pb-1">
                      <h3 className="mb-1 text-13 text-ink-3">{title}</h3>
                      <dl>
                        {keys.map(([label, ...combination]) => (
                          <div
                            key={label}
                            className="flex h-8 items-center justify-between text-14"
                          >
                            <dt>{label}</dt>
                            <dd className="flex gap-1">
                              {combination.map((key) =>
                                key === "or" ? (
                                  <span key={key} className="text-13 text-ink-3">
                                    or
                                  </span>
                                ) : (
                                  <Kbd key={key} className="h-5 min-w-5">
                                    {key}
                                  </Kbd>
                                ),
                              )}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  ))}
                </div>
              ))}
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
