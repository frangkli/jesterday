import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";

import { api, orpc } from "#/lib/api.ts";
import { type ListFields, useListChanges } from "#/lib/lists.ts";
import { listQuery } from "#/lib/queries.ts";
import { explain } from "#/lib/query-client.ts";
import type { List } from "#/shared/contract.ts";
import { newId } from "#/shared/id.ts";
import { LIMITS } from "#/shared/limits.ts";
import { isBlank } from "#/shared/text.ts";
import { Button } from "#/ui/button.tsx";
import { Confirm } from "#/ui/dialog.tsx";
import { DialogBody, DialogButtons, useUnsaved } from "#/ui/shared-dialog.tsx";
import { Switch } from "#/ui/switch.tsx";
import { TextField } from "#/ui/text-field.tsx";

const NEW: ListFields = { name: "", description: "", private: false };

/** For a new list, and to change one. */
export function ListForm({ list, onDone }: { list: List | undefined; onDone: () => void }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { remove } = useListChanges();
  const { name, description, private: isPrivate } = list ?? NEW;
  const before: ListFields = { name, description, private: isPrivate };
  const [fields, setFields] = useState(before);
  const [id] = useState(() => list?.id ?? newId());
  const [isDeleting, setDeleting] = useState(false);
  const change = (next: Partial<ListFields>) => setFields((now) => ({ ...now, ...next }));
  const isChanged =
    fields.name !== name || fields.description !== description || fields.private !== isPrivate;

  const { mutate, isPending, isSuccess, error } = useMutation({
    mutationFn: () => api.lists[list ? "update" : "create"]({ id, ...fields }),
    onSuccess: async (saved) => {
      client.setQueryData(listQuery(id).queryKey, saved);
      await client.invalidateQueries({ queryKey: orpc.lists.all.key() });
      onDone();
      if (!list) await navigate({ to: "/lists/$listId", params: { listId: id } });
    },
  });
  useUnsaved(isChanged && !isPending && !isSuccess);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutate();
  };
  return (
    <form onSubmit={submit} className="contents">
      <DialogBody className="flex flex-col gap-4">
        <TextField
          label="Name"
          value={fields.name}
          onChange={(value) => change({ name: value })}
          maxLength={LIMITS.listName}
          hasCount
          autoComplete="off"
        />
        <TextField
          label="What it’s about"
          value={fields.description}
          onChange={(value) => change({ description: value })}
          maxLength={LIMITS.listDescription}
          autoComplete="off"
        />
        <Switch
          label="Private"
          checked={fields.private}
          onChange={(on) => change({ private: on })}
        >
          {list && !isPrivate && fields.private && list.followers > 1
            ? "Only you will see it. Everyone who follows it loses it."
            : "Only you can see it, and who is in it."}
        </Switch>
        {error && (
          <p role="alert" className="text-14 text-liked">
            {explain(error, "That didn’t get saved. Check your connection.")}
          </p>
        )}
      </DialogBody>
      <DialogButtons>
        {list && (
          <Button
            variant="quiet"
            className="mr-auto text-liked! hover:bg-liked-fill!"
            onClick={() => setDeleting(true)}
          >
            Delete list
          </Button>
        )}
        <Button
          type="submit"
          variant="solid"
          disabled={isPending || isBlank(fields.name) || (list !== undefined && !isChanged)}
        >
          {list ? "Save" : "Create list"}
        </Button>
      </DialogButtons>
      {list && (
        <Confirm
          open={isDeleting}
          onOpenChange={setDeleting}
          title={`Delete “${name}”?`}
          body={
            list.followers > 1
              ? "It goes for everyone who follows it. The people in it stay where they are."
              : "The people in it stay where they are."
          }
          confirm="Delete"
          onConfirm={() => {
            onDone();
            remove(list);
            void navigate({ to: "/lists", replace: true });
          }}
        />
      )}
    </form>
  );
}
