import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

/**
 * "Look back each week" (Settings, off by default): a local notification on
 * this phone every Sunday at 7 PM inviting me to look back on my prayers in
 * the Prayers tab. It says nothing about what I prayed; it's the same
 * words every week. Nothing goes to the server.
 */
export const LOOK_BACK_ID = "prayalong-lookback";
/** expo-notifications weekly trigger: weekday 1 = Sunday. */
export const LOOK_BACK_TRIGGER = { weekday: 1, hour: 19, minute: 0 } as const;

const KEY = "lookBack.enabled";
let enabled = false;
const listeners = new Set<() => void>();

export async function loadLookBackPref(): Promise<void> {
  enabled = (await AsyncStorage.getItem(KEY).catch(() => null)) === "1";
  for (const l of listeners) l();
}

export async function setLookBackEnabled(on: boolean): Promise<void> {
  enabled = on;
  for (const l of listeners) l();
  await AsyncStorage.setItem(KEY, on ? "1" : "0").catch(() => {});
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export function useLookBackEnabled(): boolean {
  return useSyncExternalStore(subscribe, () => enabled);
}
