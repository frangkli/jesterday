import { describe, expect, test } from "vite-plus/test";

import { OwnAddress } from "./load.ts";

const HERE = "https://here.example";
const isAccepted = (address: string) => OwnAddress.safeParse(address).success;

describe("where to go after signing in", () => {
  test.each([
    "/",
    "/search?q=caf%C3%A9 au lait",
    "/lenapark/post/1#replies",
    "/.//elsewhere.example",
  ])("%j is ours", (address) => {
    expect(isAccepted(address)).toBe(true);
    expect(new URL(address, HERE).origin).toBe(HERE);
  });

  test.each([
    "//elsewhere.example",
    "/\\elsewhere.example",
    // Browsers leave tabs and line breaks out, and then these are the same as the ones above.
    "/\t/elsewhere.example/steal",
    "/\n/elsewhere.example/steal",
    "/\r\\elsewhere.example",
    "https://elsewhere.example",
    "javascript:alert(1)",
  ])("%j is not", (address) => {
    expect(isAccepted(address)).toBe(false);
    expect(new URL(address, HERE).origin).not.toBe(HERE);
  });
});
