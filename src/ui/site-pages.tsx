import { useMe } from "#/lib/me.ts";

/** What whoever runs this site wrote about its rules and about what it keeps. Often that is nothing. */
export function SitePages({ className }: { className: string }) {
  const { termsUrl, privacyUrl } = useMe().features;
  const pages = { Terms: termsUrl, Privacy: privacyUrl };
  return Object.entries(pages).map(
    ([name, url]) =>
      url && (
        <a key={name} href={url} target="_blank" rel="noreferrer" className={className}>
          {name}
        </a>
      ),
  );
}
