import { usePrayForWidget } from "../../session/usePrayForWidget";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useCallback, useEffect, type ComponentProps } from "react";
import * as QuickActions from "expo-quick-actions";
import { useQuickActionRouting } from "expo-quick-actions/router";
import { View, type ColorValue } from "react-native";
import { Tabs } from "expo-router/js-tabs";
import { ActivityBell } from "../../components/ActivityBell";
import { SettingsGear } from "../../components/SettingsGear";
import { navigationFonts, useColors } from "../../components/ui";
import { useNotificationPermission, useNotificationsEnabled, useNotificationTaps } from "../../lib/notifications";
import { usePromptSubscription, usePushTaps } from "../../lib/push";
import { useBlocked } from "../../session/hooks";
import { useFriendGraph } from "../../session/SessionProvider";
import { useLiveActivity } from "../../session/useLiveActivity";
import { useReminder } from "../../session/useReminder";
import { useLookBack } from "../../session/useLookBack";
import { useCountdownPush } from "../../session/useCountdownPush";
import { useActivitySubscription } from "../../session/useActivityNotifications";
import { useMyCircles } from "../../session/useCircles";
import { useCircleReminders } from "../../session/useCircleReminders";
import { t } from "../../i18n";
import { PRAY_QUICK_ACTION_ID } from "../../lib/prayShortcut";

type IconName = ComponentProps<typeof Ionicons>["name"];

/** Outline when idle, filled when selected (the usual iOS convention). */
function tabIcon(name: IconName, selectedName: IconName) {
  return function TabIcon({ focused, color, size }: { focused: boolean; color: ColorValue; size: number }) {
    return <Ionicons name={focused ? selectedName : name} color={color} size={size} />;
  };
}

/**
 * Today, the app's main place, sits in a raised circle in the middle of the
 * tab bar: filled when it's open, a soft ring otherwise.
 */
function TodayIcon({ focused }: { focused: boolean }) {
  const colors = useColors();
  return (
    <View
      style={{
        width: 54,
        height: 54,
        borderRadius: 27,
        marginTop: -18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: focused ? colors.accent : colors.accentSoft,
        borderWidth: 3,
        borderColor: colors.bg,
      }}
    >
      <Ionicons name={focused ? "sunny" : "sunny-outline"} size={28} color={focused ? colors.onAccent : colors.accent} />
    </View>
  );
}

export default function TabsLayout() {
  const colors = useColors();
  const { graph } = useFriendGraph();
  const blocked = useBlocked();
  const requests = [...graph.incoming].filter((uid) => !blocked.has(uid)).length;
  // Prayer circle invitations waiting for an answer, as a badge on Circles.
  const myCircles = useMyCircles();
  const circleInvites = myCircles.invites.length;
  // Weekly circle prayer-time reminders I've turned on, on this phone.
  useCircleReminders(myCircles.circles, myCircles.loaded);
  // The "Pray for" widget, from my prayer list.
  usePrayForWidget();
  // Tapping a "Time to pray" notification opens Today. (These tabs only
  // exist once signed in, so a tap while signed out just opens sign-in.)
  // An opt-in notification opens what it's about: the prayer, or my
  // profile for "praying for your request"; everything else opens Today.
  const openFromNotification = useCallback((data?: Record<string, unknown>) => {
    // A circle reminder (or circle notification) opens that circle.
    if ((data?.kind === "circle" || data?.activity === "circle") && typeof data.circleId === "string") {
      router.push({ pathname: "/circle/[id]", params: { id: data.circleId } });
      return;
    }
    // The weekly "look back" reminder opens Prayers.
    if (data?.kind === "lookBack") {
      router.navigate("/prayers");
      return;
    }
    if (data?.kind === "activity") {
      // A friend request opens Activity, to accept or decline right there.
      if (data.activity === "requests") router.push("/activity");
      else if (typeof data.postId === "string") router.push(`/post/${data.postId}`);
      else router.navigate("/profile");
      return;
    }
    router.navigate("/");
  }, []);
  useNotificationTaps(openFromNotification);
  usePushTaps(openFromNotification);
  // "Pray now" on the app icon's long-press menu; /pray decides where it goes.
  useEffect(() => {
    QuickActions.setItems([{ id: PRAY_QUICK_ACTION_ID, title: t("today.prayNow"), icon: "symbol:hands.and.sparkles", params: { href: "/pray" } }]).catch(() => {});
  }, []);
  useQuickActionRouting();
  // Listen for my opt-in notifications (prayers, reactions, comments).
  useActivitySubscription();
  // The lock-screen countdown while the prompt is open (iPhone only).
  useLiveActivity();
  // The opt-in "haven't prayed yet" reminder, scheduled on this phone.
  useReminder();
  // The weekly "look back" reminder, if turned on.
  useLookBack();
  // The anonymous token that lets the server start the Lock Screen countdown.
  useCountdownPush();
  // Push builds: this phone gets the daily "Time to pray" push only while the
  // app's notifications switch is on and the phone allows notifications.
  const permission = useNotificationPermission();
  const notificationsOn = useNotificationsEnabled();
  usePromptSubscription(permission.status === null ? null : notificationsOn && permission.status === "granted");
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.accent,
        headerStyle: { backgroundColor: colors.bg },
        headerTitleStyle: navigationFonts.headerTitleStyle,
        tabBarLabelStyle: navigationFonts.tabBarLabelStyle,
      }}
    >
      {/* Five tabs, so Today sits exactly in the middle (Settings opens from the gear on Profile). */}
      <Tabs.Screen
        name="friends"
        options={{ title: t("tabs.friends"), tabBarIcon: tabIcon("people-outline", "people"), tabBarBadge: requests || undefined }}
      />
      <Tabs.Screen name="prayers" options={{ title: t("tabs.prayers"), tabBarIcon: tabIcon("journal-outline", "journal") }} />
      <Tabs.Screen
        name="index"
        options={{
          title: t("tabs.today"),
          tabBarIcon: ({ focused }) => <TodayIcon focused={focused} />,
          tabBarAccessibilityLabel: t("tabs.today"),
          headerRight: () => <ActivityBell />,
        }}
      />
      <Tabs.Screen
        name="circles"
        options={{ title: t("tabs.circles"), tabBarIcon: tabIcon("people-circle-outline", "people-circle"), tabBarBadge: circleInvites || undefined }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: t("tabs.profile"), tabBarIcon: tabIcon("person-circle-outline", "person-circle"), headerRight: () => <SettingsGear /> }}
      />
    </Tabs>
  );
}
