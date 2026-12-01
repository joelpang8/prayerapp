import { requireOptionalNativeModule } from "expo";
import * as LiveActivity from "expo-live-activity";
import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { palettes } from "../components/ui";
import { loadRunning, nextCheckIn, planLiveActivity, saveRunning, useLiveActivityEnabled, type Running } from "../lib/liveActivity";
import { useLatestPrompt, useMyPosts, useOutbox } from "./hooks";
import { locale, t } from "../i18n";
import { formatReference, parseRefId } from "../lib/scripture/reference";

// The lock screen is dark, so the night palette (the same colors as the app).
const night = palettes.dark;
const CONFIG: LiveActivity.LiveActivityConfig = {
  backgroundColor: night.bg,
  titleColor: night.text,
  subtitleColor: night.muted,
  progressViewTint: night.flame,
  progressViewLabelColor: night.text,
  deepLinkUrl: "/",
  timerType: "digital",
  imagePosition: "left",
  imageAlign: "center",
  imageSize: { width: 24, height: 50 },
  contentFit: "contain",
};

function state(countdownTo: number, onTimeUntil: number, verseRef: string | null): LiveActivity.LiveActivityState {
  const until = new Date(onTimeUntil).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" });
  const verse = verseLabel(verseRef);
  return {
    title: t("today.timeToPray"),
    // Today's verse, by reference only (the same for everyone).
    subtitle: verse ? t("live.onTimeWithVerse", { time: until, verse }) : t("live.onTimeUntil", { time: until }),
    progressBar: { date: countdownTo },
    imageName: "candle",
    dynamicIslandImageName: "candle",
  };
}

/** "Psalm 46:10", or null without a verse (or one that can't be read). */
function verseLabel(refId: string | null): string | null {
  if (!refId) return null;
  try {
    return formatReference(parseRefId(refId));
  } catch {
    return null;
  }
}

/** The patched module's extras (patches/expo-live-activity+0.4.2.patch). */
type Extras = { activityIds?: () => string[]; endAllActivities?: () => Promise<void> };
const extras = (): Extras | null => requireOptionalNativeModule<Extras>("ExpoLiveActivity");

/** Countdowns on the Lock Screen now, including one the server started (whose id the app didn't make). */
function runningIds(): string[] {
  try {
    return extras()?.activityIds?.() ?? [];
  } catch {
    return [];
  }
}

/** Ends every countdown, including one the server started. */
async function endAll(): Promise<void> {
  await extras()?.endAllActivities?.().catch(() => {});
}

function stop(r: Running) {
  try {
    LiveActivity.stopActivity(r.activityId, { title: t("today.timeToPray"), subtitle: "" });
  } catch (err) {
    console.warn("live activity stop failed", err);
  }
}

/**
 * Starts and ends the lock-screen countdown (lib/liveActivity.ts), only
 * while the app is in front: on opening, on a post, at the window's end.
 */
export function useLiveActivity(): void {
  const enabled = useLiveActivityEnabled();
  const { prompt } = useLatestPrompt();
  const { posts, loaded } = useMyPosts();
  const { items: queued } = useOutbox();
  const posted = !!prompt && (posts.some((p) => p.promptId === prompt.id) || queued.some((q) => q.prompt.id === prompt.id));
  const running = useRef<Running | null | undefined>(undefined);
  const [tick, setTick] = useState(0);

  // Re-check when the app comes to the front (e.g. opened from the alert).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") setTick((t) => t + 1); });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== "ios" || !loaded || AppState.currentState !== "active") return;
    let live = true;
    (async () => {
      if (running.current === undefined) running.current = await loadRunning();
      if (!live) return;
      // A countdown the server started (push-to-start) for this prompt: adopt
      // it rather than start a second one.
      const pushed = runningIds();
      if (!running.current && pushed.length > 0 && prompt) {
        running.current = { promptId: prompt.id, activityId: pushed[0] };
        await saveRunning(running.current);
      }
      const plan = planLiveActivity({ enabled, prompt, posted, running: running.current, now: Date.now() });
      if (plan.kind === "stop" || (plan.kind === "start" && plan.stop)) {
        stop(plan.kind === "stop" ? plan.stop : plan.stop!);
        running.current = null;
        await saveRunning(null);
      }
      // Nothing should be showing: end any countdown the server started too.
      if (plan.kind === "stop" || plan.kind === "none") await endAll();
      if (plan.kind === "start") {
        const activityId = LiveActivity.startActivity(state(plan.countdownTo, plan.onTimeUntil, prompt?.verseRef ?? null), CONFIG);
        if (activityId) {
          running.current = { promptId: plan.promptId, activityId };
          await saveRunning(running.current);
        }
      }
    })().catch((err) => console.warn("live activity failed", err));
    // Look again at the end of the window, to end it while the app is open.
    const wait = nextCheckIn(prompt, Date.now());
    const t = wait === null ? undefined : setTimeout(() => setTick((n) => n + 1), wait + 1000);
    return () => { live = false; if (t) clearTimeout(t); };
  }, [enabled, prompt, posted, loaded, tick]);
}
