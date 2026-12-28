import { useEffect, useRef } from "react";

import { mayStart, useAutoplay } from "#/features/feed/autoplay.ts";
import type { Media } from "#/shared/contract.ts";

interface FilmProps {
  src: string;
  /** Its first picture. */
  still: string | null;
  label?: string;
  className: string;
}

/** A GIF from a search, which is a silent video. It is only fetched once it is in sight. */
export function Film({ src, still, label, className }: FilmProps) {
  const video = useRef<HTMLVideoElement>(null);
  useAutoplay(video, true);
  return (
    <video
      ref={video}
      src={src}
      poster={still ?? undefined}
      preload={still ? "none" : "metadata"}
      aria-label={label}
      muted
      loop
      playsInline
      className={className}
    />
  );
}

/** A GIF from a file moves by itself. No browser can stop that, so this draws its first picture. */
function Still({ gif: { url, width, height }, className }: { gif: Media; className: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const image = new Image();
    image.src = url;
    image.addEventListener("load", () =>
      canvas.current?.getContext("2d")?.drawImage(image, 0, 0, width, height),
    );
  }, [url, width, height]);
  return <canvas ref={canvas} width={width} height={height} className={className} />;
}

/** A GIF that goes with a post, from either place. Still for whoever asked for less movement. */
export function GifPicture({ gif, className }: { gif: Media; className: string }) {
  if (!/^blob:|\.gif$/.test(gif.url))
    return <Film src={gif.url} still={gif.poster} label={gif.alt} className={className} />;
  if (!mayStart()) return <Still gif={gif} className={className} />;
  return <img src={gif.url} alt="" draggable={false} className={className} />;
}
