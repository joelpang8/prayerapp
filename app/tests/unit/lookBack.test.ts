import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("the weekly look-back reminder: off by default, Sunday 7 PM, same words every week, opens Prayers, cleared on sign-out", () => {
  const lib = readFileSync("src/lib/lookBack.ts", "utf8");
  expect(lib).toContain("let enabled = false;");
  expect(lib).toContain("{ weekday: 1, hour: 19, minute: 0 }");
  const hook = readFileSync("src/session/useLookBack.ts", "utf8");
  expect(hook).toContain('body: t("lookBack.body")');
  expect(readFileSync("src/app/(tabs)/_layout.tsx", "utf8")).toContain('if (data?.kind === "lookBack") {');
  expect(readFileSync("src/auth/signIn.ts", "utf8")).toContain("cancelScheduledNotificationAsync(LOOK_BACK_ID)");
});
