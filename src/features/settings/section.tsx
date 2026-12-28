import type { ReactNode } from "react";

/** So that every page around the settings starts at the same height, with a title of the same size. */
export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="pt-7.5 max-tablet:px-4 max-tablet:pt-6">
    <h2 className="mb-1.5 text-14 font-strong text-ink">{title}</h2>
    {children}
  </section>
);
