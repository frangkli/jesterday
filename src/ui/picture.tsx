import { type ComponentProps, createContext, type ReactNode, use, useState } from "react";

import { useBackOnline } from "#/lib/use-online.ts";

/** Around what is out of sight when a page opens: far down, or where a phone has no room. */
export const IsOutOfSight = createContext(false);

/**
 * In the first HTML, photos give way to the scripts, and the ones further down also to those in sight:
 * `load` comes once all of these are there. On a slow connection a page full of photos would otherwise
 * stay dead until it has every one of them. Faces are small, and come with the words. Whoever scrolls
 * down doesn't wait for `load`. See `data-loaded` in styles.css.
 */
function inHtml(isOutOfSight: boolean, isPhoto: boolean): Partial<ComponentProps<"img">> {
  if (isOutOfSight) return { loading: "lazy" };
  return isPhoto ? { loading: "eager", fetchPriority: "low" } : {};
}
export const SHOW_BELOW = `for(const event of ["load","scroll"])
addEventListener(event,()=>{document.documentElement.dataset.loaded=""},{once:true})`;

interface PictureProps extends Omit<ComponentProps<"img">, "ref" | "onError"> {
  src: string;
  alt: string;
  /** Takes its place when it doesn't load, where a browser would draw a torn page. */
  instead?: ReactNode;
  onFail?: () => void;
}

export function Picture({ src, alt, instead = null, onFail, ...props }: PictureProps) {
  const [failed, setFailed] = useState<string>();
  const isOutOfSight = use(IsOutOfSight);
  if (failed === src) return <Failed onBack={() => setFailed(undefined)}>{instead}</Failed>;
  const fail = () => {
    setFailed(src);
    onFail?.();
  };
  return (
    <img
      {...props}
      {...(import.meta.env.SSR && inHtml(isOutOfSight, props.loading === "lazy"))}
      suppressHydrationWarning
      ref={(image) => {
        // It can have failed before the page came alive to hear of it.
        if (image?.complete && image.naturalWidth === 0) fail();
      }}
      src={src}
      alt={alt}
      onError={fail}
    />
  );
}

function Failed({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  useBackOnline(onBack);
  return children;
}
