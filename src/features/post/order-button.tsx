import type { ReplySort } from "#/lib/queries.ts";
import { ChevronDownIcon } from "#/ui/icons.tsx";
import { createMenu, MenuTrigger } from "#/ui/menu-trigger.tsx";

export const ORDERS = [
  { value: "relevant", label: "Most relevant" },
  { value: "recent", label: "Newest first" },
  { value: "likes", label: "Most liked" },
] as const satisfies { value: ReplySort; label: string }[];

interface Order {
  sort: ReplySort;
  onSort: (sort: ReplySort) => void;
}

/** What is in it is in order-menu.tsx. */
export const orderMenu = createMenu<Order>();

/** In which order the replies are, and a way to change that. */
export function OrderButton(order: Order) {
  const label = ORDERS.find(({ value }) => value === order.sort)?.label;
  return (
    <MenuTrigger
      handle={orderMenu}
      payload={order}
      trigger={
        <button
          type="button"
          aria-label={`Order of the replies: ${label}`}
          className="press hit -ml-2.5 flex h-8 items-center gap-0.5 rounded-lg pr-1.5 pl-2.5 font-medium select-none hover:bg-fill hover:text-ink data-popup-open:bg-fill data-popup-open:text-ink"
        >
          {label}
          <ChevronDownIcon className="text-ink-3" />
        </button>
      }
    />
  );
}
