import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { buildLiveActivityStart, isDeadToken, NIGHT } from "../functions/lib/liveActivityPush.js";

const firedAt = new Date("2026-12-01T19:00:00Z");
const token = { fcm: "fcm-1", start: "abcdef0123456789", lang: "en" };

describe("Lock Screen countdown started by push (unit)", () => {
  test("starts the app's countdown: two minutes from the moment, the app's attributes, no account anywhere", () => {
    const m = buildLiveActivityStart({ promptId: "20261201", firedAt, token });
    expect(m.token).toBe("fcm-1");
    expect(m.apns.liveActivityToken).toBe("abcdef0123456789");
    const aps = m.apns.payload.aps;
    expect(aps.event).toBe("start");
    expect(aps["attributes-type"]).toBe("LiveActivityAttributes");
    expect(aps["content-state"].timerEndDateInMilliseconds).toBe(firedAt.getTime() + 2 * 60_000);
    expect(aps["content-state"].title).toBe("Time to pray");
    expect(aps["stale-date"]).toBe(Math.floor((firedAt.getTime() + 7 * 60_000) / 1000));
    expect(aps.alert.sound).toBeUndefined();
    expect(JSON.stringify(m)).not.toMatch(/uid|userId|displayName/);
  });

  test("Spanish and Thanksgiving wording", () => {
    expect(buildLiveActivityStart({ promptId: "20261201", firedAt, token: { ...token, lang: "es" } }).apns.payload.aps["content-state"].title).toBe("Hora de orar");
    expect(buildLiveActivityStart({ promptId: "20261126", firedAt, token }).apns.payload.aps["content-state"].title).toBe("Time to give thanks");
  });

  test("matches the countdown the app starts itself", () => {
    const ui = readFileSync("../app/src/components/ui.tsx", "utf8");
    const dark = ui.slice(ui.indexOf("const dark"));
    for (const [k, v] of Object.entries(NIGHT)) expect(dark).toContain(`${k}: "${v}"`);
    const app = readFileSync("../app/src/session/useLiveActivity.ts", "utf8");
    expect(app).toContain('timerType: "digital"');
    expect(app).toContain("imageSize: { width: 24, height: 50 }");
  });

  test("only tokens that are truly gone are deleted, never on a payload mistake", () => {
    expect(isDeadToken("messaging/registration-token-not-registered")).toBe(true);
    expect(isDeadToken("messaging/invalid-argument")).toBe(false);
    expect(isDeadToken(undefined)).toBe(false);
  });
});
