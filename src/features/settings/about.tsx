import { TitleHeader } from "#/shell/page-header.tsx";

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
    words: "A post says when it went out, and on the right the day it was written.",
  },
];

/** Also for people who aren't signed in. */
export const About = () => (
  <>
    <TitleHeader title="How it works" back />
    <div className="max-w-120 max-tablet:px-4">
      {ABOUT.map(({ title, words }) => (
        <section key={title} className="pt-7 max-tablet:pt-6">
          <h2 className="text-15 font-strong">{title}</h2>
          <p className="mt-1 text-15 text-pretty text-ink-2">{words}</p>
        </section>
      ))}
    </div>
  </>
);
