import type { TokenMessage } from "firebase-admin/messaging";
import { GRACE_MS, occasionFor, WINDOW_MS } from "./dailyPrompt";

/**
 * The Lock Screen countdown, started by the server when the daily prompt
 * fires (iOS 17.2+ push-to-start), for phones that registered an anonymous
 * token (liveActivityTokens/{installId}: no account, name or anything else).
 * The countdown is the same one the app starts itself (expo-live-activity's
 * LiveActivityAttributes, with the app's night colors and candle), so the
 * attributes below must match app/src/session/useLiveActivity.ts.
 */
export type LiveActivityToken = { fcm: string; start: string; lang: "en" | "es" };

/** app/src/components/ui.tsx palettes.dark (the lock screen is dark). */
export const NIGHT = { bg: "#15130F", text: "#EEE7DB", muted: "#A69D90", flame: "#EDA548" } as const;

const WORDING = {
  en: {
    title: "Time to pray",
    thanks: "Time to give thanks",
    subtitle: "Pause and pray right now",
    alertBody: "Pause and pray right now. You have two minutes.",
  },
  es: {
    title: "Hora de orar",
    thanks: "Hora de dar gracias",
    subtitle: "Detente y ora ahora mismo",
    alertBody: "Detente y ora ahora mismo. Tienes dos minutos.",
  },
};

export function buildLiveActivityStart(opts: { promptId: string; firedAt: Date; token: LiveActivityToken }): TokenMessage {
  const w = WORDING[opts.token.lang] ?? WORDING.en;
  const fired = opts.firedAt.getTime();
  const title = occasionFor(opts.promptId) === "thanksgiving" ? w.thanks : w.title;
  return {
    token: opts.token.fcm,
    apns: {
      liveActivityToken: opts.token.start,
      headers: {
        "apns-priority": "10",
        "apns-push-type": "liveactivity",
        // A countdown that arrives after the window has no point.
        "apns-expiration": String(Math.floor((fired + WINDOW_MS + GRACE_MS) / 1000)),
      },
      payload: {
        aps: {
          timestamp: Math.floor(Date.now() / 1000),
          event: "start",
          "content-state": {
            title,
            subtitle: w.subtitle,
            timerEndDateInMilliseconds: fired + WINDOW_MS,
            imageName: "candle",
            dynamicIslandImageName: "candle",
          },
          "attributes-type": "LiveActivityAttributes",
          attributes: {
            name: "ExpoLiveActivity",
            backgroundColor: NIGHT.bg,
            titleColor: NIGHT.text,
            subtitleColor: NIGHT.muted,
            progressViewTint: NIGHT.flame,
            progressViewLabelColor: NIGHT.text,
            deepLinkUrl: "/",
            timerType: "digital",
            imagePosition: "left",
            imageAlign: "center",
            imageWidth: 24,
            imageHeight: 50,
            contentFit: "contain",
          },
          // Shown as stale once the on-time window has passed; the app ends it
          // when opened or after posting.
          "stale-date": Math.floor((fired + WINDOW_MS + GRACE_MS) / 1000),
          "relevance-score": 100,
          // Starting a Live Activity by push needs an alert; no sound (the
          // regular "Time to pray" notification already makes one).
          alert: { title, body: w.alertBody },
        },
      },
    },
  };
}

/** FCM errors meaning a token is gone for good (the app was deleted, or the token changed). */
export function isDeadToken(code: string | undefined): boolean {
  // Not "invalid-argument": that can be the message itself, and deleting
  // every token for a mistake in the payload would be a disaster.
  return code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token";
}

/** How long an untouched token is kept (the app refreshes it whenever it opens). */
export const TOKEN_MAX_AGE_MS = 60 * 24 * 60 * 60 * 1000;
