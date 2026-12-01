import * as Crypto from "expo-crypto";
import * as LiveActivity from "expo-live-activity";
import { requireOptionalNativeModule } from "expo";
import { useEffect } from "react";
import { Platform } from "react-native";
import { db } from "../firebase";
import { currentLang } from "../i18n";
import { useLiveActivityEnabled } from "../lib/liveActivity";
import { forgetCountdownToken, saveCountdownToken } from "../lib/liveActivityToken";
import { useNotificationPermission } from "../lib/notifications";
import { getFcmToken, pushAvailable } from "../lib/push";

/** The patched expo-live-activity module (patches/expo-live-activity+0.4.2.patch). */
type Native = { getPushToStartToken?: () => string | null };

/**
 * Keeps this phone's anonymous countdown token (lib/liveActivityToken.ts)
 * in step: saved while the Lock Screen countdown switch is on and
 * notifications are allowed (push builds, iOS 17.2+), deleted otherwise.
 */
export function useCountdownPush(): void {
  const enabled = useLiveActivityEnabled();
  const permission = useNotificationPermission();
  const wanted = Platform.OS === "ios" && pushAvailable() && enabled && permission.status === "granted";
  useEffect(() => {
    if (permission.status === null) return; // not checked yet
    if (!wanted) {
      void forgetCountdownToken(db);
      return;
    }
    let live = true;
    const save = async (start: string | null | undefined) => {
      if (!live || !start) return;
      const fcm = await getFcmToken();
      if (!fcm || !live) return;
      await saveCountdownToken(db, Crypto.getRandomBytes, { fcm, start, lang: currentLang() });
    };
    const native = requireOptionalNativeModule<Native>("ExpoLiveActivity");
    void save(native?.getPushToStartToken?.()).catch((err) => console.warn("countdown token failed", err));
    const sub = LiveActivity.addActivityPushToStartTokenListener((e) => {
      void save(e.activityPushToStartToken).catch((err) => console.warn("countdown token failed", err));
    });
    return () => { live = false; sub?.remove(); };
  }, [wanted, permission.status]);
}
