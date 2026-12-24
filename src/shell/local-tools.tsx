import { Menu as Base } from "@base-ui/react/menu";
import { useQuery } from "@tanstack/react-query";

import { cn } from "#/lib/cn.ts";
import { samplePeopleQuery, signInAs } from "#/lib/local.ts";
import { useMe } from "#/lib/me.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { CheckIcon, ChevronRightIcon, PlusIcon, SkipIcon, SmallPersonIcon } from "#/ui/icons.tsx";
import { MenuItem, menuRow } from "#/ui/menu.tsx";
import { useFloating } from "#/ui/surface.tsx";

import { skipDays } from "./skip-time.tsx";

/** For a developer's machine: be someone else, and see what a month from now looks like. */
export function LocalTools() {
  const { person: me } = useMe();
  const { data: people = [] } = useQuery(samplePeopleQuery);
  const popup = useFloating("max-h-(--available-height) w-60 overflow-y-auto p-1");
  return (
    <Base.Group>
      <Base.GroupLabel className="px-2.5 pt-1.5 pb-1 text-13 text-ink-3">
        Local tools, only on this machine
      </Base.GroupLabel>
      <Base.SubmenuRoot>
        <Base.SubmenuTrigger
          className={cn(menuRow, "outline-none data-highlighted:bg-fill data-popup-open:bg-fill")}
        >
          <SmallPersonIcon />
          <span className="grow">Switch person</span>
          <ChevronRightIcon />
        </Base.SubmenuTrigger>
        <Base.Portal>
          <Base.Positioner sideOffset={4} alignOffset={-4} collisionPadding={12} className="z-40">
            <Base.Popup className={popup}>
              <MenuItem
                icon={<PlusIcon className="size-5" />}
                onClick={() => void signInAs("newcomer", "/")}
              >
                Someone new
              </MenuItem>
              {people.map((person) => (
                <MenuItem
                  key={person.id}
                  icon={<Avatar person={person} size={20} />}
                  detail={person.id === me?.id && <CheckIcon />}
                  onClick={() => void signInAs(person)}
                >
                  {person.name}
                </MenuItem>
              ))}
            </Base.Popup>
          </Base.Positioner>
        </Base.Portal>
      </Base.SubmenuRoot>
      <MenuItem icon={<SkipIcon />} onClick={() => skipDays(7)}>
        Skip a week
      </MenuItem>
      <MenuItem icon={<SkipIcon />} onClick={() => skipDays(30)}>
        Skip a month
      </MenuItem>
    </Base.Group>
  );
}
