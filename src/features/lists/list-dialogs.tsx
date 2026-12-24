import { SharedDialog } from "#/ui/shared-dialog.tsx";

import { ListForm } from "./list-form.tsx";
import { ListPicker } from "./list-picker.tsx";
import { listForm, listPicker } from "./open-dialogs.ts";

export const ListDialogs = () => (
  <>
    <SharedDialog handle={listForm} title={({ list }) => (list ? "Edit list" : "New list")}>
      {({ list }, close) => <ListForm key={list?.id} list={list} onDone={close} />}
    </SharedDialog>
    <SharedDialog handle={listPicker} title={({ name }) => `${name} in your lists`}>
      {(person) => <ListPicker key={person.id} person={person} />}
    </SharedDialog>
  </>
);
