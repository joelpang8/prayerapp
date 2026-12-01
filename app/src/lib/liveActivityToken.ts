import AsyncStorage from "@react-native-async-storage/async-storage";
import { deleteDoc, doc, serverTimestamp, setDoc, type Firestore } from "firebase/firestore";

/**
 * The anonymous token that lets the server start the Lock Screen countdown
 * when the daily prompt fires (iOS 17.2+), stored at
 * liveActivityTokens/{installId}. Deliberately not linked to the account:
 * the id is random, made on this phone and known only to it; the document
 * holds the two tokens and the language, nothing else. Saved only while the
 * Lock Screen countdown switch is on in a push build, refreshed when the app
 * opens, deleted when the switch goes off, on sign-out and before deleting
 * the account. The server also forgets tokens untouched for 60 days.
 */
const INSTALL_KEY = "liveActivity.installId";
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export function newInstallId(randomBytes: (n: number) => Uint8Array): string {
  return Array.from(randomBytes(32), (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export async function installId(randomBytes: (n: number) => Uint8Array): Promise<string> {
  const saved = await AsyncStorage.getItem(INSTALL_KEY).catch(() => null);
  if (saved && /^[A-Za-z0-9]{32}$/.test(saved)) return saved;
  const id = newInstallId(randomBytes);
  await AsyncStorage.setItem(INSTALL_KEY, id).catch(() => {});
  return id;
}

export async function saveCountdownToken(
  db: Firestore,
  randomBytes: (n: number) => Uint8Array,
  token: { fcm: string; start: string; lang: "en" | "es" },
): Promise<void> {
  const id = await installId(randomBytes);
  await setDoc(doc(db, "liveActivityTokens", id), { ...token, updatedAt: serverTimestamp() });
}

/** Deletes this phone's token (if it has one) and forgets the id, so a later one is unrelated. */
export async function forgetCountdownToken(db: Firestore): Promise<void> {
  const saved = await AsyncStorage.getItem(INSTALL_KEY).catch(() => null);
  if (!saved) return;
  await deleteDoc(doc(db, "liveActivityTokens", saved)).catch(() => {});
  await AsyncStorage.removeItem(INSTALL_KEY).catch(() => {});
}
