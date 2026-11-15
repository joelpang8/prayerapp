import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { isLocked } from "../../src/lib/prayLock";

const me = { uid: "me", latestPromptId: "20261115", prayed: false };

test("friends' prayers for today are locked until I've prayed", () => {
  expect(isLocked({ authorId: "sam", promptId: "20261115" }, me)).toBe(true);
  expect(isLocked({ authorId: "sam", promptId: "20261115" }, { ...me, prayed: true })).toBe(false);
});

test("my own prayers and earlier days are never locked", () => {
  expect(isLocked({ authorId: "me", promptId: "20261115" }, me)).toBe(false);
  expect(isLocked({ authorId: "sam", promptId: "20261114" }, me)).toBe(false);
  expect(isLocked({ authorId: "sam", promptId: "20261115" }, { ...me, latestPromptId: null })).toBe(false);
});

test("Today and the prayer screen use it; a locked prayer's comments and reactions aren't loaded", () => {
  const today = readFileSync("src/app/(tabs)/index.tsx", "utf8");
  expect(today).toContain("{todayLocked && <LockedPrayers");
  const post = readFileSync("src/app/post/[id].tsx", "utf8");
  expect(post).toContain("useComments(locked ? null");
  expect(post).toContain("useReactions(locked ? null");
  // Waiting-to-send counts as prayed.
  expect(readFileSync("src/session/hooks.ts", "utf8")).toContain("queued.some((q) => q.prompt.id === latestPromptId)");
});
