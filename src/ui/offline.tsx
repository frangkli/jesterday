import { Empty } from "./empty.tsx";

/** Instead of whatever could not be fetched. */
export const Offline = () => (
  <Empty title="You’re offline">
    This loads by itself once you’re back. Anything you’ve scheduled is safe and will still go out.
  </Empty>
);
