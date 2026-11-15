import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { View } from "react-native";
import { t, tn } from "../i18n";
import { useProfiles } from "../session/useProfiles";
import { Avatar } from "./Avatar";
import { Button, fonts, makeStyles, Muted, Text, useColors } from "./ui";

/**
 * "Pray first": in place of friends' prayers for today until I've prayed.
 * Shows who has prayed (their names and photos, which friends see anyway),
 * never what they wrote or their photo of the moment.
 */
export function LockedPrayers({ authorIds, canPray }: { authorIds: readonly string[]; canPray: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const unique = [...new Set(authorIds)];
  const people = useProfiles(new Set(unique));
  const names = unique.map((u) => people.get(u)?.displayName).filter((n): n is string => !!n);
  const who = names.length === 0 ? "" : names.length <= 2 ? names.join(t("locked.and")) : t("locked.someAndMore", { first: names[0], second: names[1], count: names.length - 2 });
  return (
    <View style={styles.card} accessible accessibilityLabel={`${tn("locked.title", unique.length)}. ${t("locked.body")}`}>
      <View style={styles.faces}>
        {unique.slice(0, 5).map((u, i) => (
          <View key={u} style={[styles.face, i > 0 && styles.overlap]}>
            <Avatar path={people.get(u)?.avatarPath ?? null} name={people.get(u)?.displayName ?? ""} size={36} />
          </View>
        ))}
        <View style={styles.lock}><Ionicons name="lock-closed" size={16} color={colors.accent} /></View>
      </View>
      <Text style={styles.title}>{tn("locked.title", unique.length)}</Text>
      {!!who && <Muted>{who}</Muted>}
      <Text style={styles.body}>{t("locked.body")}</Text>
      {canPray && <Button title={t("today.prayNow")} onPress={() => router.push("/compose")} />}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { backgroundColor: colors.accentSoft, borderRadius: 16, padding: 16, gap: 8, alignItems: "center", marginTop: 8 },
  faces: { flexDirection: "row", alignItems: "center" },
  face: { borderRadius: 20, borderWidth: 2, borderColor: colors.accentSoft },
  overlap: { marginLeft: -10 },
  lock: { marginLeft: 8, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontFamily: fonts.display, color: colors.text, textAlign: "center" },
  body: { fontSize: 15, color: colors.text, textAlign: "center" },
}));
