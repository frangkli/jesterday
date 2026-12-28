// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, expect, test, vi } from "vite-plus/test";

import type { List } from "#/shared/contract.ts";

import { person } from "../../test/posts.ts";
import { api } from "./api.ts";
import { useListChanges, useLists } from "./lists.ts";
import { meQuery } from "./me.ts";
import { listsQuery } from "./queries.ts";

vi.mock("./api.ts", async () => {
  const { createTanstackQueryUtils } = await import("@orpc/tanstack-query");
  const { createApi } = await import("#/shared/client.ts");
  const real = createApi({ origin: "http://localhost" });
  return {
    api: {
      lists: { pin: vi.fn<typeof real.lists.pin>(), order: vi.fn<typeof real.lists.order>() },
    },
    orpc: createTanstackQueryUtils(real),
  };
});
vi.mock("@tanstack/react-router", () => ({ useRouter: () => ({ latestLocation: { href: "/" } }) }));
const [pin, order] = [vi.mocked(api.lists.pin), vi.mocked(api.lists.order)];
afterEach(cleanup);

const list = (id: string, pinned: boolean): List => ({
  id,
  owner: person("me"),
  name: id,
  description: "",
  private: false,
  members: 0,
  followers: 1,
  mine: { following: true, pinned, member: false },
  has: null,
});

function Lists() {
  const lists = useLists();
  const change = useListChanges();
  return (
    <>
      {lists.map((one) => (
        <button key={one.id} onClick={() => change.pin(one, !one.mine.pinned)}>
          {one.name}
          {one.mine.pinned && " pinned"}
        </button>
      ))}
      <button onClick={() => change.order(["b", "a"])}>turn around</button>
    </>
  );
}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(meQuery.queryKey, {
    person: { ...person("me"), bio: "", followers: 0, following: 0, relation: null },
    setup: null,
    unread: 0,
    scheduled: 0,
    features: {
      signIn: false,
      local: true,
      clerkKey: null,
      signInWithX: false,
      klipyKey: null,
      termsUrl: null,
      privacyUrl: null,
    },
  });
  client.setQueryData(listsQuery.queryKey, [
    list("a", true),
    list("b", true),
    list("c", false),
    list("d", false),
  ]);
  // The lists are asked for again after a change. Here they never come back.
  vi.spyOn(client, "invalidateQueries").mockReturnValue(new Promise(() => {}));
  render(
    <QueryClientProvider client={client}>
      <Suspense>
        <Lists />
      </Suspense>
    </QueryClientProvider>,
  );
}
const names = () =>
  screen
    .getAllByRole("button")
    .map((button) => button.textContent)
    .slice(0, -1);

test("a list that is pinned joins the end of the pinned ones at once, and goes back when it fails", async () => {
  show();
  const answer = Promise.withResolvers<{ ok: true }>();
  pin.mockReturnValueOnce(answer.promise);
  await userEvent.click(screen.getByText("d"));
  await waitFor(() => expect(names()).toEqual(["a pinned", "b pinned", "d pinned", "c"]));
  answer.reject(new Error("offline"));
  await waitFor(() => expect(names()).toEqual(["a pinned", "b pinned", "c", "d"]));
});

test("another order holds until the lists have it themselves", async () => {
  show();
  order.mockResolvedValueOnce({ ok: true });
  await userEvent.click(screen.getByText("turn around"));
  await waitFor(() => expect(names()).toEqual(["b pinned", "a pinned", "c", "d"]));
  expect(order).toHaveBeenCalledWith({ ids: ["b", "a"] });
});
