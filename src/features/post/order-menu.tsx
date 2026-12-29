import { MenuChoice, SharedMenu } from "#/ui/menu.tsx";

import { ORDERS, orderMenu } from "./order-button.tsx";

export const OrderMenu = () => (
  <SharedMenu handle={orderMenu} alignOffset={-10}>
    {(order) =>
      order && (
        <MenuChoice value={order.sort} onChange={order.onSort} options={ORDERS} closeOnClick />
      )
    }
  </SharedMenu>
);
