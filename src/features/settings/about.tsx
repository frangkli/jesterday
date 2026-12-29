import { TitleHeader } from "#/ui/page-header.tsx";
import { SitePages } from "#/ui/site-pages.tsx";

import { Section } from "./section.tsx";

const ABOUT = [
  {
    title: "Posts go out later",
    words:
      "When you press Post, your words start waiting. They go out a month from now, unless you choose another day: a week from now at the soonest, 18 months at the latest. Quotes and reposts wait too.",
  },
  {
    title: "Nobody can tell",
    words:
      "Until that day only you can see that a post exists. People you mention or quote hear about it when it goes out.",
  },
  {
    title: "You can’t change it",
    words:
      "What is written stays as it is. You can delete it, before or after it went out. On the day it was due, people then see that you deleted something, but not what.",
  },
  {
    title: "Some things don’t wait",
    words: "Replies, likes, votes and follows happen right away.",
  },
  {
    title: "Both dates show",
    words: "A post says when it was written, and when people first saw it.",
  },
];

const quietLink = "hit rounded-[3px] text-13 text-ink-3 hover-fade hover:text-ink";

/** Also for people who aren't signed in. */
export const About = () => (
  <>
    <TitleHeader title="How it works" back />
    <div className="max-w-120 text-pretty text-ink-2">
      {ABOUT.map(({ title, words }) => (
        <Section key={title} title={title}>
          {words}
        </Section>
      ))}
      <p className="flex gap-5 pt-7 max-tablet:px-4">
        <SitePages className={quietLink} />
        {/* Of what this is built with, which asks for that. Only a build writes the file. */}
        {import.meta.env.PROD && (
          <a href="/licenses.txt" target="_blank" rel="noreferrer" className={quietLink}>
            Licences
          </a>
        )}
      </p>
    </div>
  </>
);
