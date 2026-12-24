import { Dialog } from "@base-ui/react/dialog";
import { useRef } from "react";

import { cn } from "#/lib/cn.ts";
import { MOD } from "#/lib/keys.ts";
import { useCompose } from "#/state/compose.tsx";
import { IconButton } from "#/ui/button.tsx";
import { backdropClass, dialogClass } from "#/ui/dialog.tsx";
import { CloseIcon } from "#/ui/icons.tsx";
import { Kbd } from "#/ui/kbd.tsx";

/** The list of keys that shortcuts.tsx and the composer listen to. */
const GROUPS: { title: string; keys: [label: string, ...keys: string[]][] }[] = [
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
    title: "In a feed",
    keys: [
      ["Next post", "J"],
      ["Previous post", "K"],
      ["Open", "↵"],
      ["Like", "L"],
      ["Reply", "R"],
      ["Save", "S"],
    ],
  },
  {
    title: "While writing",
    keys: [
      ["Change the date", MOD, "."],
      ["Post", MOD, "↵"],
      ["Move by day or week", "←", "↑", "↓", "→"],
      ["Move by month", "PgUp", "PgDn"],
    ],
  },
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
            className={cn(dialogClass, "w-full max-w-96 pb-3")}
          >
            <div className="flex h-12 items-center justify-between pr-1.5 pl-5">
              <Dialog.Title className="text-15 font-strong">Keyboard shortcuts</Dialog.Title>
              <Dialog.Close
                render={
                  <IconButton label="Close">
                    <CloseIcon />
                  </IconButton>
                }
              />
            </div>
            {GROUPS.map(({ title, keys }) => (
              <section key={title} className="px-5 pt-3 pb-1">
                <h3 className="mb-1 text-13 text-ink-3">{title}</h3>
                <dl>
                  {keys.map(([label, ...combination]) => (
                    <div key={label} className="flex h-8 items-center justify-between text-14">
                      <dt>{label}</dt>
                      <dd className="flex gap-1">
                        {combination.map((key) => (
                          <Kbd key={key} className="h-5 min-w-5">
                            {key}
                          </Kbd>
                        ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
