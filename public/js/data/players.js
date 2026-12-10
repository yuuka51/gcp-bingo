import {
  collection, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { applyMark, createCard } from "../lib/bingo.js";

export async function joinRoom(db, room, uid, name) {
  const reference = doc(db, "rooms", room.id, "players", uid);
  return runTransaction(db, async (transaction) => {
    const existing = await transaction.get(reference);
    if (existing.exists()) return { uid, ...existing.data() };
    const player = {
      name,
      card: createCard(room.topics.map(({ id }) => id)),
      marked: [],
      joinedAt: serverTimestamp(),
      bingoCount: 0,
    };
    transaction.set(reference, player);
    return player;
  });
}

export function subscribePlayer(db, roomId, uid, onValue, onError) {
  return onSnapshot(doc(db, "rooms", roomId, "players", uid), (snapshot) => {
    onValue(snapshot.exists() ? { uid: snapshot.id, ...snapshot.data() } : null);
  }, onError);
}

export function subscribePlayers(db, roomId, onValue, onError) {
  const playersQuery = query(collection(db, "rooms", roomId, "players"), orderBy("joinedAt", "asc"));
  return onSnapshot(playersQuery, (snapshot) => onValue(snapshot.docs.map((item) => ({ uid: item.id, ...item.data() }))), onError);
}

export async function markCell(db, room, player, index) {
  if (room.status !== "open") throw new Error("抽選は終了しています。");
  if (index === 12) return { changed: false, bingoCount: player.bingoCount ?? 0 };
  const topicId = player.card[index];
  if (!room.drawn.includes(topicId)) throw new Error("このお題はまだ抽選されていません。");
  const playerRef = doc(db, "rooms", room.id, "players", player.uid);
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(playerRef);
    if (!snapshot.exists()) throw new Error("参加者情報が見つかりません。");
    const current = snapshot.data();
    const { changed, marked, bingoCount, firstBingo } = applyMark(current, index, room.drawn);
    if (!changed) return { changed: false, bingoCount };
    const update = { marked, bingoCount };
    // ダブルビンゴ以上賞は2列目が揃った時刻の先着順なので、初めて2列以上になった時刻を残す
    // 本変更前から2列以上だった参加者には書かず、集計時に初回ビンゴ時刻で代用する
    if (bingoCount >= 2 && (current.bingoCount ?? 0) < 2 && !current.doubleAt) update.doubleAt = serverTimestamp();
    if (firstBingo) {
      update.bingoAt = serverTimestamp();
      transaction.set(doc(db, "rooms", room.id, "events", player.uid), {
        type: "bingo",
        uid: player.uid,
        playerName: current.name,
        at: serverTimestamp(),
      });
    }
    transaction.update(playerRef, update);
    return { changed: true, bingoCount, firstBingo };
  });
}
