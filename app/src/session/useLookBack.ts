import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { t } from "../i18n";
import { LOOK_BACK_ID, LOOK_BACK_TRIGGER, useLookBackEnabled } from "../lib/lookBack";
import { useNotificationPermission } from "../lib/notifications";

/** Schedules or cancels the weekly "look back" reminder (lib/lookBack.ts). */
export function useLookBack(): void {
  const on = useLookBackEnabled();
  const permission = useNotificationPermission();
  useEffect(() => {
    void (async () => {
      await Notifications.cancelScheduledNotificationAsync(LOOK_BACK_ID).catch(() => {});
      if (!on) return;
      if (permission.status !== "granted") await permission.request();
      await Notifications.scheduleNotificationAsync({
        identifier: LOOK_BACK_ID,
        content: { title: t("lookBack.title"), body: t("lookBack.body"), data: { kind: "lookBack" } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, ...LOOK_BACK_TRIGGER },
      }).catch((err) => console.warn("look back reminder failed", err));
    })();
    // Re-run only when turned on or off.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
}
