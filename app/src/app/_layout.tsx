import { loadLookBackPref } from "../lib/lookBack";
import { loadCrashReportsPref } from "../lib/crashReports";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, type Href, type Theme } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import { Centered, fontAssets, fonts, navigationFonts, palettes, useColors } from "../components/ui";
import * as Linking from "expo-linking";
import { loadAppearance } from "../lib/appearance";
import { loadPrayingPrefs } from "../lib/prayingPrefs";
import { justFinishedProfile } from "../lib/tutorial";
import { loadTextSize } from "../lib/textSize";
import { loadVoicePrefs } from "../lib/voicePrefs";
import { loadLiveActivityPref } from "../lib/liveActivity";
import { loadReminderPref } from "../lib/reminder";
import { loadLangPref, useLang } from "../i18n/prefs";
import { t } from "../i18n";
import { usernameFromLink } from "../lib/invite";
import { circleCodeFromLink } from "../lib/circleLink";
import { configureNotifications } from "../lib/notifications";
import { SessionProvider, useSession } from "../session/SessionProvider";

// Before any screen: prompts show as alerts even while the app is open.
configureNotifications();

// The launch screen stays up until the first real screen is ready (fonts,
// appearance and whether someone is signed in), then fades, so there's no
// spinner flash in between. Never longer than SPLASH_MAX_MS, e.g. offline.
const SPLASH_MAX_MS = 5000;
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: 300 });
const hideSplash = () => { SplashScreen.hideAsync().catch(() => {}); };

function RootNavigator() {
  const colors = useColors();
  const session = useSession();
  // Signing in (or finishing onboarding) always lands on Today, the middle
  // tab, rather than whichever tab is first or was open at sign-out.
  const wasReady = useRef<boolean | null>(null);
  const ready = session.status === "ready";
  const previousStatus = useRef<typeof session.status | null>(null);
  // An invite link opened while signed out is remembered and opened once
  // they've signed in (when signed in, the router opens it by itself).
  const url = Linking.useLinkingURL();
  const pendingInvite = useRef<string | null>(null);
  useEffect(() => {
    if (ready) return;
    const name = usernameFromLink(url);
    const code = circleCodeFromLink(url);
    if (name) pendingInvite.current = `/u/${name}`;
    else if (code) pendingInvite.current = `/circle-join/${code}`;
  }, [url, ready]);
  useEffect(() => {
    if (session.status === "loading") return;
    if (ready && wasReady.current === false) {
      router.replace("/");
      const path = pendingInvite.current;
      pendingInvite.current = null;
      if (path) router.push(path as Href);
      // A brand-new account sees "How PrayAlong works" once, over Today.
      if (justFinishedProfile(previousStatus.current, session.status)) router.push("/welcome");
    }
    wasReady.current = ready;
    previousStatus.current = session.status;
  }, [ready, session.status]);
  useEffect(() => { if (session.status !== "loading") hideSplash(); }, [session.status]);
  if (session.status === "loading") return <Centered />;
  // Pushed screens (profile, post) show a header with a back button.
  const pushed = {
    headerShown: true,
    headerBackTitle: t("common.back"),
    headerStyle: { backgroundColor: colors.bg },
    headerTitleStyle: navigationFonts.headerTitleStyle,
    headerBackTitleStyle: { fontFamily: fonts.body },
    headerShadowVisible: false,
  };
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={session.status === "signedOut"}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={session.status === "needsProfile"}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={session.status === "ready"}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="pray" options={{ animation: "none" }} />
        <Stack.Screen name="compose" options={{ presentation: "modal" }} />
        <Stack.Screen name="edit-profile" options={{ presentation: "modal" }} />
        <Stack.Screen name="profile/[uid]" options={pushed} />
        <Stack.Screen name="post/[id]" options={{ ...pushed, title: t("titles.prayer") }} />
        <Stack.Screen name="activity" options={{ ...pushed, title: t("titles.activity") }} />
        <Stack.Screen name="u/[username]" options={{ ...pushed, title: t("titles.invite") }} />
        <Stack.Screen name="read/[ref]" options={{ ...pushed, title: t("titles.read") }} />
        <Stack.Screen name="verse-card/[ref]" options={{ ...pushed, title: t("verseCard.title") }} />
        <Stack.Screen name="circle/new" options={{ ...pushed, title: t("circleNew.title") }} />
        <Stack.Screen name="circle/[id]" options={{ ...pushed, title: t("circles.title") }} />
        <Stack.Screen name="circle-members/[id]" options={{ ...pushed, title: t("circleMembers.title") }} />
        <Stack.Screen name="circle-year/[id]" options={{ ...pushed, title: t("circleYear.short") }} />
        <Stack.Screen name="circle-join/[code]" options={{ ...pushed, title: t("circleJoin.title") }} />
        <Stack.Screen name="welcome" options={{ presentation: "fullScreenModal", gestureEnabled: false }} />
        <Stack.Screen name="prayer-list/index" options={{ ...pushed, title: t("plist.title") }} />
        <Stack.Screen name="prayer-list/edit" options={{ ...pushed, title: t("plist.addTitle") }} />
        <Stack.Screen name="settings" options={{ ...pushed, title: t("tabs.settings") }} />
        <Stack.Screen name="delete-account" options={{ ...pushed, title: t("titles.deleteAccount") }} />
      </Stack.Protected>
    </Stack>
  );
}

/** Navigation's own colors (tab bar, headers, screen backgrounds) from the app's palette. */
function useNavigationTheme(): Theme {
  const colors = useColors();
  return useMemo(() => {
    const base = colors === palettes.dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.bg,
        card: colors.bg,
        text: colors.text,
        border: colors.border,
        notification: colors.danger,
      },
    };
  }, [colors]);
}

export default function RootLayout() {
  // Fonts load from the app bundle in a moment. If loading ever fails, carry
  // on: text falls back to the system font rather than blocking the app.
  // The icon font loads with the text fonts, so tab icons don't pop in late.
  const [fontsLoaded, fontError] = useFonts({ ...fontAssets, ...Ionicons.font });
  const [appearanceLoaded, setAppearanceLoaded] = useState(false);
  useEffect(() => { Promise.all([loadAppearance(), loadTextSize(), loadPrayingPrefs(), loadVoicePrefs(), loadLiveActivityPref(), loadLangPref(), loadReminderPref(), loadCrashReportsPref(), loadLookBackPref()]).finally(() => setAppearanceLoaded(true)); }, []);
  useEffect(() => {
    const t = setTimeout(hideSplash, SPLASH_MAX_MS);
    return () => clearTimeout(t);
  }, []);
  const theme = useNavigationTheme();
  const lang = useLang();
  if ((!fontsLoaded && !fontError) || !appearanceLoaded) return <Centered />;
  return (
    <ThemeProvider value={theme}>
      <SessionProvider>
        {/* "auto" follows the app's appearance, including a forced Light/Dark. */}
        <StatusBar style="auto" />
        {/* Keyed on the language, so changing it redraws every screen. */}
        <RootNavigator key={lang} />
      </SessionProvider>
    </ThemeProvider>
  );
}
