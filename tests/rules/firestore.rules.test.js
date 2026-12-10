import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from "firebase/firestore";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectId = "demo-gcp-bingo";
let environment;

const topics = Array.from({ length: 24 }, (_, index) => ({
  id: `t${index}`,
  name: `Topic ${index}`,
  desc: "Description",
  iconKey: `i${index}`,
}));
const card = [...topics.slice(0, 12).map(({ id }) => id), "FREE", ...topics.slice(12).map(({ id }) => id)];

function roomData(hostUid = "host", overrides = {}) {
  return {
    hostUid,
    title: "Test room",
    status: "open",
    topics,
    drawn: [],
    createdAt: Timestamp.now(),
    schedule: { startedAt: null, introMin: 3, drawMin: 15, rankingMin: 10, bufferMin: 2 },
    prizes: { double: 5, single: 15 },
    result: { entries: [] },
    ...overrides,
  };
}

async function seedRoom(overrides = {}) {
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "rooms/room1"), roomData("host", overrides));
  });
}

before(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: fs.readFileSync(path.resolve(__dirname, "../../firestore.rules"), "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
});

beforeEach(async () => environment.clearFirestore());
after(async () => environment.cleanup());

test("rooms require authentication, allow get, and always deny list", async () => {
  await seedRoom();
  await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), "rooms/room1")));
  await assertSucceeds(getDoc(doc(environment.authenticatedContext("player").firestore(), "rooms/room1")));
  await assertFails(getDocs(collection(environment.authenticatedContext("player").firestore(), "rooms")));
});

async function seedDocument(path, data = { note: "test" }) {
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), path), data);
  });
}

test("registered hosts can create valid rooms only for their own UID", async () => {
  await seedDocument("admins/creator");
  const db = environment.authenticatedContext("creator").firestore();
  await assertSucceeds(setDoc(doc(db, "rooms/valid"), roomData("creator")));
  await assertFails(setDoc(doc(db, "rooms/wrong-host"), roomData("someone-else")));
  await assertFails(setDoc(doc(db, "rooms/few-topics"), roomData("creator", { topics: topics.slice(0, 23) })));
  await assertFails(setDoc(doc(db, "rooms/no-double-prize"), roomData("creator", { prizes: { double: 0, single: 1 } })));
  await assertFails(setDoc(doc(db, "rooms/no-single-prize"), roomData("creator", { prizes: { double: 1, single: 0 } })));
  await assertSucceeds(setDoc(doc(db, "rooms/minimum-prizes"), roomData("creator", { prizes: { double: 1, single: 1 } })));
});

test("unregistered users cannot create rooms while access is restricted", async () => {
  const db = environment.authenticatedContext("stranger").firestore();
  await assertFails(setDoc(doc(db, "rooms/blocked"), roomData("stranger")));
  await assertFails(setDoc(doc(environment.unauthenticatedContext().firestore(), "rooms/anon"), roomData("stranger")));
});

test("anyone signed in can create rooms while the open-access flag exists", async () => {
  await seedDocument("config/open");
  const db = environment.authenticatedContext("stranger").firestore();
  await assertSucceeds(setDoc(doc(db, "rooms/open"), roomData("stranger")));
  await assertFails(setDoc(doc(db, "rooms/wrong-host"), roomData("someone-else")));
  await assertFails(setDoc(doc(environment.unauthenticatedContext().firestore(), "rooms/anon"), roomData("stranger")));
});

test("clients cannot read or write the allowlist or the open-access flag", async () => {
  await seedDocument("admins/creator");
  await seedDocument("config/open");
  const db = environment.authenticatedContext("creator").firestore();
  await assertFails(getDoc(doc(db, "admins/creator")));
  await assertFails(setDoc(doc(db, "admins/self"), { note: "self" }));
  await assertFails(getDoc(doc(db, "config/open")));
  await assertFails(setDoc(doc(db, "config/open"), { note: "self" }));
});

test("only the host can update rooms and status cannot move backwards", async () => {
  await seedRoom();
  await assertFails(updateDoc(doc(environment.authenticatedContext("player").firestore(), "rooms/room1"), { drawn: ["t0"] }));
  const hostDb = environment.authenticatedContext("host").firestore();
  await assertSucceeds(updateDoc(doc(hostDb, "rooms/room1"), { drawn: ["t0"] }));
  await assertSucceeds(updateDoc(doc(hostDb, "rooms/room1"), { status: "ranking", rankingStartedAt: Timestamp.now() }));
  await assertFails(updateDoc(doc(hostDb, "rooms/room1"), { status: "open" }));
});

test("the host can cancel an open room by closing it directly, and a closed room stays closed", async () => {
  await seedRoom();
  const hostDb = environment.authenticatedContext("host").firestore();
  await assertFails(updateDoc(doc(environment.authenticatedContext("player").firestore(), "rooms/room1"), { status: "closed" }));
  await assertSucceeds(updateDoc(doc(hostDb, "rooms/room1"), { status: "closed" }));
  await assertFails(updateDoc(doc(hostDb, "rooms/room1"), { status: "open" }));
});

test("a card that repeats the same topic is rejected", async () => {
  await seedRoom();
  const db = environment.authenticatedContext("player").firestore();
  const duplicated = [...card];
  duplicated[0] = card[1];
  await assertFails(setDoc(doc(db, "rooms/room1/players/player"), { name: "Alice", card: duplicated, marked: [], joinedAt: Timestamp.now(), bingoCount: 0 }));
  await assertSucceeds(setDoc(doc(db, "rooms/room1/players/player"), { name: "Alice", card, marked: [], joinedAt: Timestamp.now(), bingoCount: 0 }));
});

test("players can create and update only their own document while room is open", async () => {
  await seedRoom();
  const playerDb = environment.authenticatedContext("player").firestore();
  const player = { name: "Alice", card, marked: [], joinedAt: Timestamp.now(), bingoCount: 0 };
  await assertSucceeds(setDoc(doc(playerDb, "rooms/room1/players/player"), player));
  await assertFails(setDoc(doc(environment.authenticatedContext("other").firestore(), "rooms/room1/players/player2"), player));
  await assertSucceeds(updateDoc(doc(playerDb, "rooms/room1/players/player"), { marked: [0], bingoCount: 0 }));
  await assertFails(updateDoc(doc(playerDb, "rooms/room1/players/player"), { marked: [0, 1, 2], bingoCount: 0 }));
  await assertFails(updateDoc(doc(playerDb, "rooms/room1/players/player"), { name: "Changed" }));
  await assertSucceeds(getDoc(doc(environment.authenticatedContext("host").firestore(), "rooms/room1/players/player")));
  await assertFails(getDoc(doc(environment.authenticatedContext("other").firestore(), "rooms/room1/players/player")));
});

test("first bingo rejects a player update without its event", async () => {
  await seedRoom({ drawn: ["t0"] });
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "rooms/room1/players/player"), { name: "Alice", card, marked: [], joinedAt: Timestamp.now(), bingoCount: 0 });
  });
  const db = environment.authenticatedContext("player").firestore();
  await assertFails(updateDoc(doc(db, "rooms/room1/players/player"), { marked: [0], bingoCount: 1, bingoAt: serverTimestamp() }));
});

test("first bingo atomically updates the player and creates one event", async () => {
  await seedRoom({ drawn: ["t0", "t1", "t2", "t3", "t4"] });
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "rooms/room1/players/player"), { name: "Alice", card, marked: [0, 1, 2, 3], joinedAt: Timestamp.now(), bingoCount: 0 });
  });
  const db = environment.authenticatedContext("player").firestore();
  await assertFails(updateDoc(doc(db, "rooms/room1/players/player"), { marked: [0, 1, 2, 3, 4], bingoCount: 1, bingoAt: Timestamp.fromMillis(1) }));
  const batch = writeBatch(db);
  batch.update(doc(db, "rooms/room1/players/player"), { marked: [0, 1, 2, 3, 4], bingoCount: 1, bingoAt: serverTimestamp() });
  batch.set(doc(db, "rooms/room1/events/player"), { type: "bingo", uid: "player", playerName: "Alice", at: serverTimestamp() });
  await assertSucceeds(batch.commit());
});

test("second line records doubleAt once with the server time", async () => {
  const bingoAt = Timestamp.fromMillis(1_000);
  await seedRoom({ drawn: topics.map(({ id }) => id) });
  await environment.withSecurityRulesDisabled(async (context) => {
    // 1列目(0-4)が揃い済み。5,10,15 を開けた状態で 20 を開けると2列目(0,5,10,15,20)が揃う
    await setDoc(doc(context.firestore(), "rooms/room1/players/player"), { name: "Alice", card, marked: [0, 1, 2, 3, 4, 5, 10, 15], joinedAt: Timestamp.now(), bingoCount: 1, bingoAt });
  });
  const db = environment.authenticatedContext("player").firestore();
  const ref = doc(db, "rooms/room1/players/player");
  await assertFails(updateDoc(ref, { marked: [0, 1, 2, 3, 4, 5, 10, 15, 20], bingoCount: 2 }));
  await assertFails(updateDoc(ref, { marked: [0, 1, 2, 3, 4, 5, 10, 15, 20], bingoCount: 2, doubleAt: Timestamp.fromMillis(1) }));
  await assertSucceeds(updateDoc(ref, { marked: [0, 1, 2, 3, 4, 5, 10, 15, 20], bingoCount: 2, doubleAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { marked: [0, 1, 2, 3, 4, 5, 10, 15, 20, 6], bingoCount: 2, doubleAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref, { marked: [0, 1, 2, 3, 4, 5, 10, 15, 20, 6], bingoCount: 2 }));
});

test("players who already had two lines before doubleAt existed can keep playing without it", async () => {
  await seedRoom({ drawn: topics.map(({ id }) => id) });
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "rooms/room1/players/player"), { name: "Alice", card, marked: [0, 1, 2, 3, 4, 5, 10, 15, 20], joinedAt: Timestamp.now(), bingoCount: 2, bingoAt: Timestamp.fromMillis(1_000) });
  });
  const ref = doc(environment.authenticatedContext("player").firestore(), "rooms/room1/players/player");
  await assertFails(updateDoc(ref, { marked: [0, 1, 2, 3, 4, 5, 10, 15, 20, 6], bingoCount: 2, doubleAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref, { marked: [0, 1, 2, 3, 4, 5, 10, 15, 20, 6], bingoCount: 2 }));
});

test("doubleAt cannot be written before a second line", async () => {
  await seedRoom({ drawn: topics.map(({ id }) => id) });
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "rooms/room1/players/player"), { name: "Alice", card, marked: [0, 1, 2, 3, 4], joinedAt: Timestamp.now(), bingoCount: 1, bingoAt: Timestamp.fromMillis(1_000) });
  });
  const db = environment.authenticatedContext("player").firestore();
  await assertFails(updateDoc(doc(db, "rooms/room1/players/player"), { marked: [0, 1, 2, 3, 4, 5], bingoCount: 1, doubleAt: serverTimestamp() }));
});

test("events are one document per participant, must accompany first bingo, and cannot be changed", async () => {
  await seedRoom({ drawn: ["t0", "t1", "t2", "t3", "t4"] });
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "rooms/room1/players/player"), { name: "Alice", card, marked: [0, 1, 2, 3], joinedAt: Timestamp.now(), bingoCount: 0 });
  });
  const playerDb = environment.authenticatedContext("player").firestore();
  const eventRef = doc(playerDb, "rooms/room1/events/player");
  await assertFails(setDoc(eventRef, { type: "bingo", uid: "player", playerName: "Alice", at: serverTimestamp() }));

  const batch = writeBatch(playerDb);
  batch.update(doc(playerDb, "rooms/room1/players/player"), { marked: [0, 1, 2, 3, 4], bingoCount: 1, bingoAt: serverTimestamp() });
  batch.set(eventRef, { type: "bingo", uid: "player", playerName: "Alice", at: serverTimestamp() });
  await assertSucceeds(batch.commit());

  await assertFails(setDoc(eventRef, { type: "bingo", uid: "player", playerName: "Alice", at: serverTimestamp() }));
  await assertFails(updateDoc(eventRef, { playerName: "Changed" }));
  await assertFails(setDoc(doc(environment.authenticatedContext("other").firestore(), "rooms/room1/events/player2"), { type: "bingo", uid: "player", playerName: "Alice", at: serverTimestamp() }));
  await assertSucceeds(getDocs(collection(environment.authenticatedContext("other").firestore(), "rooms/room1/events")));
});

test("player writes stop after ranking begins", async () => {
  await seedRoom({ status: "ranking", rankingStartedAt: Timestamp.now() });
  const db = environment.authenticatedContext("player").firestore();
  await assertFails(setDoc(doc(db, "rooms/room1/players/player"), { name: "Alice", card, marked: [], joinedAt: Timestamp.now(), bingoCount: 0 }));
});
