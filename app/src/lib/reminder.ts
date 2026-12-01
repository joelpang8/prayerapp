import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

/**
 * "Remind me if I haven't prayed" (Settings → Notifications, off by
 * default). A notification on this phone 30 minutes after the day's prompt
 * if I haven't posted. It's scheduled on the phone only once the prompt has
 * fired and the app has seen it (so the day's moment stays secret), and
 * cancelled when I post or turn it off. Nothing goes to the server.
 */
export const REMINDER_AFTER_MS = 30 * 60_000;
export const REMINDER_ID = "prayalong-reminder";

/** When the reminder comes: 30 minutes after the moment, or in the evening (8 PM on the phone). */
export type ReminderWhen = "soon" | "evening";
export const EVENING_HOUR = 20;

export type ReminderPlan = { kind: "schedule"; at: number; promptId: string } | { kind: "cancel" };

export function planReminder(input: {
  enabled: boolean;
  prompt: { id: string; firedAt: Date } | null;
  /** I've posted for this prompt, or a post is waiting to send. */
  posted: boolean;
  now: number;
  /** Default "soon" (30 minutes after). */
  when?: ReminderWhen;
}): ReminderPlan {
  const { enabled, prompt, posted, now, when = "soon" } = input;
  if (!enabled || !prompt || posted) return { kind: "cancel" };
  const soon = prompt.firedAt.getTime() + REMINDER_AFTER_MS;
  // Evening: 8 PM on the phone the day the prompt went out, and never sooner
  // than 30 minutes after it (a late-evening prompt gets the usual reminder).
  const evening = new Date(prompt.firedAt);
  evening.setHours(EVENING_HOUR, 0, 0, 0);
  const at = when === "evening" ? Math.max(evening.getTime(), soon) : soon;
  // Already past: no reminder now (I'm in the app anyway).
  return at > now ? { kind: "schedule", at, promptId: prompt.id } : { kind: "cancel" };
}

const KEY = "reminder.enabled";
const WHEN_KEY = "reminder.when";
let enabled = false;
let when: ReminderWhen = "soon";
const listeners = new Set<() => void>();

export async function loadReminderPref(): Promise<void> {
  try {
    enabled = (await AsyncStorage.getItem(KEY)) === "1";
    when = (await AsyncStorage.getItem(WHEN_KEY)) === "evening" ? "evening" : "soon";
  } catch {
    // Off.
  }
  for (const l of listeners) l();
}

export function setReminderEnabled(on: boolean): void {
  enabled = on;
  for (const l of listeners) l();
  AsyncStorage.setItem(KEY, on ? "1" : "0").catch(() => {});
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export function useReminderEnabled(): boolean {
  return useSyncExternalStore(subscribe, () => enabled);
}

export function setReminderWhen(value: ReminderWhen): void {
  when = value;
  for (const l of listeners) l();
  AsyncStorage.setItem(WHEN_KEY, value).catch(() => {});
}

export function useReminderWhen(): ReminderWhen {
  return useSyncExternalStore(subscribe, () => when);
}
