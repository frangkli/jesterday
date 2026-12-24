import type { PersonCard } from "#/shared/contract.ts";
import { IconButton } from "#/ui/button.tsx";
import { MoreIcon } from "#/ui/icons.tsx";
import { createMenu, MenuTrigger } from "#/ui/menu-trigger.tsx";

/** What is in it is in person-menus.tsx. */
export const personMenu = createMenu<PersonCard>();

export const PersonMenuButton = ({ person }: { person: PersonCard }) => (
  <MenuTrigger
    handle={personMenu}
    payload={person}
    trigger={
      <IconButton label={`More about ${person.name}`}>
        <MoreIcon />
      </IconButton>
    }
  />
);
