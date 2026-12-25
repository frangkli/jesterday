import { type ComponentProps, type ReactNode, useState } from "react";

import { useBackOnline } from "#/lib/use-online.ts";

interface PictureProps extends Omit<ComponentProps<"img">, "ref" | "onError"> {
  src: string;
  alt: string;
  /** Takes its place when it doesn't load, where a browser would draw a torn page. */
  instead?: ReactNode;
  onFail?: () => void;
}

export function Picture({ src, alt, instead = null, onFail, ...props }: PictureProps) {
  const [failed, setFailed] = useState<string>();
  if (failed === src) return <Failed onBack={() => setFailed(undefined)}>{instead}</Failed>;
  const fail = () => {
    setFailed(src);
    onFail?.();
  };
  return (
    <img
      {...props}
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
