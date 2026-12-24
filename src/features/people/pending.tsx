import { FeedSkeleton } from "#/features/feed/feed.tsx";
import { BackButton, PageHeader } from "#/shell/page-header.tsx";

import { PeopleSkeleton } from "./people-list.tsx";

/** While a profile is on its way: the same shapes, so its photo and name only have to appear. */
export const PendingProfile = () => (
  <>
    <PageHeader>
      <BackButton />
      <p className="text-15 font-strong">Profile</p>
    </PageHeader>
    <div className="flex items-center gap-4 pt-5 max-tablet:flex-col max-tablet:items-start max-tablet:gap-5 max-tablet:px-4 max-tablet:pt-4">
      <span className="skeleton size-20 shrink-0 rounded-full" />
      <span className="flex flex-col gap-3">
        <span className="skeleton h-3.5 w-40 rounded-full" />
        <span className="skeleton h-2.5 w-24 rounded-full" />
      </span>
    </div>
    <span className="skeleton mt-6 mb-28 block h-2.5 w-64 rounded-full max-tablet:mx-4" />
    <FeedSkeleton count={3} />
  </>
);

/** While it isn't known yet whose followers they are. */
export const PendingPeople = () => (
  <>
    <PageHeader>
      <BackButton />
      <span className="skeleton h-2.5 w-28 rounded-full" />
    </PageHeader>
    <div className="pt-13">
      <PeopleSkeleton />
    </div>
  </>
);
