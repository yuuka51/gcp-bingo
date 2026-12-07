import { collection, onSnapshot, orderBy, query, where } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

export function subscribeBingoEvents(db, roomId, joinedAt, onEvent, onError) {
  if (!joinedAt) return () => {};
  const eventsQuery = query(
    collection(db, "rooms", roomId, "events"),
    where("at", ">", joinedAt),
    orderBy("at", "asc"),
  );
  let initial = true;
  return onSnapshot(eventsQuery, (snapshot) => {
    if (initial) {
      initial = false;
      return;
    }
    for (const change of snapshot.docChanges()) {
      if (change.type === "added") onEvent({ uid: change.doc.id, ...change.doc.data() });
    }
  }, onError);
}
