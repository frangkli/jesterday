import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { type FormEvent, useEffect, useState } from "react";

import { Pages } from "#/features/feed/feed.tsx";
import { api } from "#/lib/api.ts";
import { changeName } from "#/lib/cache.ts";
import { useMe } from "#/lib/me.ts";
import { uploadPhoto } from "#/lib/media/crop.ts";
import { slide } from "#/lib/motion.ts";
import { profileQuery } from "#/lib/queries.ts";
import { explain } from "#/lib/query-client.ts";
import type { Profile } from "#/shared/contract.ts";
import { LIMITS } from "#/shared/limits.ts";
import { isBlank } from "#/shared/text.ts";
import { Avatar } from "#/ui/avatar.tsx";
import { Button } from "#/ui/button.tsx";
import { CameraIcon, SmallCloseIcon } from "#/ui/icons.tsx";
import { DialogBody, DialogButtons, SharedDialog, useUnsaved } from "#/ui/shared-dialog.tsx";
import { TextField } from "#/ui/text-field.tsx";
import { toast } from "#/ui/toast.ts";

import { profileEditor } from "./edit-profile-button.tsx";
import { HandleField, useHandleCheck } from "./handle-field.tsx";
import { PhotoCrop, type Shape } from "./photo-crop.tsx";

export function ProfileEditor() {
  const { person } = useMe();
  return (
    <SharedDialog handle={profileEditor} title="Edit profile" className="tablet:max-w-120">
      {(_, close) =>
        person && (
          <Pages
            name={person.id}
            failed="Your profile didn’t load"
            skeleton={<div className="h-120" />}
          >
            <Editor handle={person.handle} onDone={close} />
          </Pages>
        )
      }
    </SharedDialog>
  );
}

/** A picture that was cut to size and waits to be sent. */
interface NewPhoto {
  file: Blob;
  size: { width: number; height: number };
  url: string;
}
/** Undefined leaves it as it is, null takes it away. */
type PhotoChange = NewPhoto | null | undefined;

interface Cropping {
  shape: Shape;
  picture: ImageBitmap;
  url: string;
}

/** The browser holds on to a picture until it is told that nobody shows it any more. */
function useLetGo(url: string | undefined) {
  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url);
  }, [url]);
}

const send = async (photo: PhotoChange) =>
  photo ? (await uploadPhoto(photo.file, photo.size)).id : photo;

function Editor({ handle, onDone }: { handle: string; onDone: () => void }) {
  // As it was when the dialog opened. A fetch in the meantime must not change what is being written.
  const { data } = useSuspenseQuery(profileQuery(handle));
  const [before] = useState(data);
  const [fields, setFields] = useState(() => fieldsOf(before));
  const [avatar, setAvatar] = useState<PhotoChange>();
  const [banner, setBanner] = useState<PhotoChange>();
  const [cropping, setCropping] = useState<Cropping | null>(null);
  const change = (next: Partial<typeof fields>) => setFields((now) => ({ ...now, ...next }));
  const save = useSaveProfile(before, onDone);
  useLetGo(avatar?.url);
  useLetGo(banner?.url);
  useLetGo(cropping?.url);
  const { problem } = useHandleCheck(fields.handle, before.handle);

  const isChanged =
    avatar !== undefined ||
    banner !== undefined ||
    JSON.stringify(fields) !== JSON.stringify(fieldsOf(before));
  useUnsaved(isChanged && !save.isPending && !save.isSuccess);

  const choose = async (shape: Shape, file: File) => {
    try {
      const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
      setCropping({ shape, picture, url: URL.createObjectURL(file) });
    } catch {
      toast("That file can’t be opened. Try a JPEG or a PNG", undefined, "note");
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ fields, avatar, banner });
  };
  const shownAvatar = avatar === undefined ? before.avatar : (avatar?.url ?? null);
  const shownBanner = banner === undefined ? before.banner : (banner?.url ?? null);
  return (
    <div className="relative flex min-h-0 grow flex-col overflow-hidden tablet:rounded-b-2xl">
      <m.form
        onSubmit={submit}
        inert={cropping !== null}
        initial={false}
        animate={{ x: cropping ? "-24%" : "0%" }}
        transition={slide}
        className="flex min-h-0 grow flex-col"
      >
        <DialogBody className="flex flex-col gap-4">
          <BannerField
            src={shownBanner}
            onChoose={(file) => void choose("wide", file)}
            onRemove={() => setBanner(null)}
          />
          <div className="flex items-center gap-4">
            <Avatar person={{ name: fields.name || before.name, avatar: shownAvatar }} size={80} />
            <FileButton onChoose={(file) => void choose("round", file)}>
              {shownAvatar ? "Change photo" : "Add a photo"}
            </FileButton>
            {shownAvatar && (
              <Button size={32} variant="quiet" className="-ml-3" onClick={() => setAvatar(null)}>
                Remove
              </Button>
            )}
          </div>
          <TextField
            label="Name"
            value={fields.name}
            onChange={(name) => change({ name })}
            maxLength={LIMITS.name}
            autoComplete="name"
          />
          <HandleField
            value={fields.handle}
            onChange={(value) => change({ handle: value })}
            current={before.handle}
          />
          <TextField
            label="Bio"
            value={fields.bio}
            onChange={(bio) => change({ bio })}
            maxLength={LIMITS.bio}
            hasCount
            isLong
          />
          <TextField
            label="Location"
            value={fields.location}
            onChange={(location) => change({ location })}
            maxLength={LIMITS.location}
            autoComplete="off"
          />
          <TextField
            label="Website"
            value={fields.website}
            onChange={(website) => change({ website })}
            maxLength={LIMITS.website}
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            spellCheck={false}
          />
        </DialogBody>
        {save.error && (
          <p
            role="alert"
            className="border-t border-line px-5 py-3 text-14 text-liked max-tablet:px-4"
          >
            {explain(save.error, "That didn’t get saved. Check your connection.")}
          </p>
        )}
        <DialogButtons>
          <Button
            type="submit"
            variant="solid"
            disabled={!isChanged || isBlank(fields.name) || problem !== null || save.isPending}
          >
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogButtons>
      </m.form>
      <AnimatePresence>
        {cropping && (
          <m.div
            initial={{ x: "100%" }}
            animate={{ x: "0%" }}
            exit={{ x: "100%" }}
            transition={slide}
            className="absolute inset-0 flex flex-col bg-floating"
          >
            <PhotoCrop
              {...cropping}
              onDone={(file, size) => {
                const set = cropping.shape === "round" ? setAvatar : setBanner;
                set({ file, size, url: URL.createObjectURL(file) });
                setCropping(null);
              }}
              onCancel={() => setCropping(null)}
            />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const fieldsOf = ({ name, handle, bio, location, website }: Profile) => ({
  name,
  handle,
  bio,
  location,
  website,
});

interface Changes {
  fields: ReturnType<typeof fieldsOf>;
  avatar: PhotoChange;
  banner: PhotoChange;
}

/** Sends the pictures, then the words, and writes the answer into everything that shows you. */
function useSaveProfile(before: Profile, onDone: () => void) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return useMutation({
    mutationFn: async ({ fields, avatar, banner }: Changes) => {
      const [avatarId, bannerId] = await Promise.all([send(avatar), send(banner)]);
      return api.me.update({ ...fields, avatarId, bannerId });
    },
    onSuccess: async (profile) => {
      changeName(client, profile);
      client.setQueryData(profileQuery(profile.handle).queryKey, profile);
      onDone();
      const [, first, ...rest] = pathname.split("/");
      if (first === before.handle && profile.handle !== before.handle)
        await navigate({ href: `/${[profile.handle, ...rest].join("/")}`, replace: true });
    },
  });
}

interface FileButtonProps {
  onChoose: (file: File) => void;
  children: string;
}

const PICTURES = "image/jpeg,image/png,image/webp,image/avif,image/gif,image/heic";

const PictureInput = ({ onChoose, label }: { onChoose: (file: File) => void; label: string }) => (
  <input
    type="file"
    accept={PICTURES}
    aria-label={label}
    onChange={({ currentTarget }) => {
      const [file] = currentTarget.files ?? [];
      if (file) onChoose(file);
      // Choosing the same file again should work too.
      currentTarget.value = "";
    }}
    className="absolute inset-0 cursor-pointer opacity-0 file:cursor-pointer"
  />
);

const FileButton = ({ onChoose, children }: FileButtonProps) => (
  <span className="press relative inline-flex h-8 items-center rounded-lg bg-raised px-3 text-14 font-medium shadow-control select-none focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus hover:bg-[color-mix(in_srgb,var(--raised),var(--ink)_4%)] max-tablet:h-10">
    {children}
    <PictureInput onChoose={onChoose} label={children} />
  </span>
);

interface BannerFieldProps {
  src: string | null;
  onChoose: (file: File) => void;
  onRemove: () => void;
}

function BannerField({ src, onChoose, onRemove }: BannerFieldProps) {
  return (
    <div className="photo-edge relative aspect-3/1 shrink-0 rounded-xl bg-fill">
      {src && <img src={src} alt="" className="absolute size-full rounded-xl object-cover" />}
      <span className="absolute inset-0 rounded-xl focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
        <span
          className={
            src
              ? "absolute top-1/2 left-1/2 flex size-11 -translate-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md"
              : "absolute inset-0 flex items-center justify-center gap-2 text-14 text-ink-2"
          }
        >
          <CameraIcon />
          {!src && "Add a banner"}
        </span>
        <PictureInput onChoose={onChoose} label={src ? "Change the banner" : "Add a banner"} />
      </span>
      {src && (
        <button
          type="button"
          aria-label="Remove the banner"
          onClick={onRemove}
          className="press hit absolute! top-2 right-2 flex size-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md hover:bg-black/75"
        >
          <SmallCloseIcon />
        </button>
      )}
    </div>
  );
}
