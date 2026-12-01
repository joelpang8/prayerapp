import { afterAll, beforeAll, beforeEach, describe, test } from "vitest";
import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";
import { seed, seedUser, setupEnv, signedInAs, signedOut } from "./helpers.js";

// liveActivityTokens/{installId}: anonymous Lock Screen countdown tokens.
let env;
beforeAll(async () => { env = await setupEnv(); });
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seedUser(env, "alice");
  await seedUser(env, "bob");
});

const ID = "A".repeat(32);
const ref = (db, id = ID) => doc(db, "liveActivityTokens", id);
const token = (over = {}) => ({ fcm: "fcm-token:abc", start: "0a1b2c3d4e5f6a7b8c9d", lang: "en", updatedAt: serverTimestamp(), ...over });

describe("anonymous Lock Screen countdown tokens", () => {
  test("a signed-in phone can save, refresh and delete its own", async () => {
    const db = signedInAs(env, "alice");
    await assertSucceeds(setDoc(ref(db), token()));
    await assertSucceeds(setDoc(ref(db), token({ start: "ffff0000ffff0000ffff" })));
    await assertSucceeds(deleteDoc(ref(db)));
  });

  test("nothing but the tokens and language: no account id or anything else", async () => {
    const db = signedInAs(env, "alice");
    await assertFails(setDoc(ref(db), { ...token(), uid: "alice" }));
    await assertFails(setDoc(ref(db), token({ start: "not-hex!" })));
    await assertFails(setDoc(ref(db), token({ fcm: "" })));
    await assertFails(setDoc(ref(db), token({ lang: "fr" })));
    await assertFails(setDoc(ref(db), token({ updatedAt: Timestamp.fromMillis(0) })));
    await assertFails(setDoc(ref(db, "short"), token()));
    await assertFails(setDoc(ref(signedOut(env)), token()));
  });

  test("nobody can read or list them, not even the phone that saved it", async () => {
    await seed(env, (db) => setDoc(ref(db), { ...token(), updatedAt: Timestamp.now() }));
    await assertFails(getDoc(ref(signedInAs(env, "alice"))));
    await assertFails(getDocs(collection(signedInAs(env, "bob"), "liveActivityTokens")));
    await assertFails(getDoc(ref(signedOut(env))));
  });
});
