/** Where things are, also while a profile is on its way. */
export const placeOf = {
  banner:
    "mt-4 aspect-3/1 w-full rounded-xl max-tablet:-mx-4 max-tablet:mt-0 max-tablet:w-[calc(100%+--spacing(8))] max-tablet:rounded-none",
  who: "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 pt-5 max-tablet:grid-cols-[1fr_auto] max-tablet:pt-4",
  name: "min-w-0 max-tablet:order-1 max-tablet:col-span-2 max-tablet:mt-3",
};

export const Name = ({ children }: { children: string }) => (
  <h1
    dir="auto"
    className="line-clamp-2 text-left text-22 font-strong wrap-anywhere max-narrow:text-18"
  >
    {children}
  </h1>
);
