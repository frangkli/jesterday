// @vitest-environment happy-dom
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vite-plus/test";

import type { Counts, Post } from "#/shared/contract.ts";

import { post } from "../../test/posts.ts";
import { api } from "./api.ts";
import { meQuery } from "./me.ts";
import { useLike, usePending } from "./posts.ts";
import { createQueryClient } from "./query-client.ts";

vi.mock("./api.ts", async () => {
  const { createTanstackQueryUtils } = await import("@orpc/tanstack-query");
  const { createApi } = await import("#/shared/client.ts");
  const real = createApi({ origin: "http://localhost" });
  return {
    api: { posts: { like: vi.fn<typeof real.posts.like>() } },
    orpc: createTanstackQueryUtils(real),
  };
});
vi.mock("@tanstack/react-router", () => ({ useRouter: () => ({}) }));
const like = vi.mocked(api.posts.like);
afterEach(() => {
  cleanup();
  like.mockReset();
});

const counts = (likes: number): Counts => ({ ...post("one").counts, likes });

const page = vi.fn<() => Promise<{ post: Post }>>();

function LikeButton() {
  const { data } = useQuery({ queryKey: ["page"], queryFn: page, staleTime: Infinity });
  const shown = usePending(data?.post ?? post("one"));
  const toggle = useLike();
  return (
    <button aria-pressed={shown.mine.liked} onClick={() => toggle(shown)}>
      Like {shown.counts.likes}
    </button>
  );
}

function show(client = new QueryClient()) {
  client.setQueryData(meQuery.queryKey, {
    person: { ...post("one").author, bio: "", followers: 0, following: 0, relation: null },
    setup: null,
    unread: 0,
    scheduled: 0,
    features: {
      signIn: false,
      clerkKey: null,
      signInWithX: false,
      local: true,
      klipyKey: null,
      termsUrl: null,
      privacyUrl: null,
    },
  });
  client.setQueryData(["page"], { post: post("one") });
  render(
    <QueryClientProvider client={client}>
      <LikeButton />
    </QueryClientProvider>,
  );
  return client;
}
const button = (name: string, pressed: boolean) => screen.findByRole("button", { name, pressed });

test("a like shows before the server answers, and goes away if it fails", async () => {
  const answer = Promise.withResolvers<Counts>();
  like.mockReturnValueOnce(answer.promise);
  show();
  await userEvent.click(await button("Like 4", false));
  await button("Like 5", true);
  answer.reject(new Error("offline"));
  expect(await button("Like 4", false)).toBeTruthy();
});

test("without a connection a like goes back at once, and doesn’t wait for one", async () => {
  onlineManager.setOnline(false);
  try {
    like.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    show(createQueryClient());
    await userEvent.click(await button("Like 4", false));
    await vi.waitFor(() => expect(like).toHaveBeenCalledOnce());
    await button("Like 4", false);
  } finally {
    onlineManager.setOnline(true);
  }
});

test("quick taps reach the server one at a time, in order", async () => {
  const first = Promise.withResolvers<Counts>();
  like.mockReturnValueOnce(first.promise).mockResolvedValueOnce(counts(4));
  show();
  await userEvent.click(await button("Like 4", false));
  await userEvent.click(await button("Like 5", true));
  await button("Like 4", false);
  expect(like).toHaveBeenCalledTimes(1);
  first.resolve(counts(5));
  await vi.waitFor(() => expect(like).toHaveBeenCalledTimes(2));
  expect(like.mock.calls.map(([{ on }]) => on)).toEqual([true, false]);
  await button("Like 4", false);
});

test("an answer from before the like doesn’t take it back", async () => {
  const [older, newer] = [
    Promise.withResolvers<{ post: Post }>(),
    Promise.withResolvers<{ post: Post }>(),
  ];
  page.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
  like.mockResolvedValueOnce(counts(5));
  const client = show();
  void client.refetchQueries({ queryKey: ["page"] });
  await userEvent.click(await button("Like 4", false));
  await vi.waitFor(() => expect(page).toHaveBeenCalledTimes(2));
  older.resolve({ post: post("one") });
  await new Promise((resolve) => setTimeout(resolve, 20));
  await button("Like 5", true);
  const liked = { ...post("one"), counts: counts(6), mine: { ...post("one").mine, liked: true } };
  newer.resolve({ post: liked });
  await button("Like 6", true);
});
