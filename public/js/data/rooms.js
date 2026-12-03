import {
  addDoc, arrayUnion, collection, doc, onSnapshot, runTransaction,
  serverTimestamp, updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { DEFAULT_PRIZES } from "../lib/prizes.js";
import { DEFAULT_SCHEDULE } from "../lib/timekeeper.js";

export async function createRoom(db, hostUid, { title, topics }) {
  const reference = await addDoc(collection(db, "rooms"), {
    hostUid,
    title,
    status: "open",
    topics,
    drawn: [],
    createdAt: serverTimestamp(),
    schedule: { startedAt: null, ...DEFAULT_SCHEDULE },
    prizes: { ...DEFAULT_PRIZES },
    result: { entries: [] },
  });
  return reference.id;
}

export function subscribeRoom(db, roomId, onValue, onError) {
  return onSnapshot(doc(db, "rooms", roomId), (snapshot) => {
    onValue(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null);
  }, onError);
}

export function saveRoomSettings(db, roomId, schedule, prizes) {
  return updateDoc(doc(db, "rooms", roomId), { schedule, prizes });
}

export function startRoom(db, roomId) {
  return updateDoc(doc(db, "rooms", roomId), { "schedule.startedAt": serverTimestamp() });
}

export async function drawTopic(db, roomId) {
  return runTransaction(db, async (transaction) => {
    const reference = doc(db, "rooms", roomId);
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("ルームが見つかりません。");
    const room = snapshot.data();
    if (room.status !== "open" || !room.schedule?.startedAt) throw new Error("現在は抽選できません。");
    const drawn = new Set(room.drawn);
    const remaining = room.topics.filter(({ id }) => !drawn.has(id));
    if (!remaining.length) throw new Error("未抽選のお題がありません。");
    const selected = remaining[Math.floor(Math.random() * remaining.length)];
    transaction.update(reference, { drawn: [...room.drawn, selected.id] });
    return selected;
  });
}

export function finishDrawing(db, roomId) {
  return updateDoc(doc(db, "rooms", roomId), { status: "ranking", rankingStartedAt: serverTimestamp() });
}

export function announceResult(db, roomId, entry) {
  return updateDoc(doc(db, "rooms", roomId), { "result.entries": arrayUnion(entry) });
}

export function closeRoom(db, roomId) {
  return updateDoc(doc(db, "rooms", roomId), { status: "closed" });
}
