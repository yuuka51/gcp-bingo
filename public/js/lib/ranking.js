import { completedLines } from "./bingo.js";

function timestampMillis(value) {
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (Number.isFinite(value?.seconds)) return value.seconds * 1000 + (value.nanoseconds ?? 0) / 1_000_000;
  if (value instanceof Date) return value.getTime();
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function scorePlayer(player, drawn) {
  // 保存済みの bingoCount は信用せず、実際にタップ済みかつ抽選済みのマスだけを再検証する。
  const count = completedLines(player.card, player.marked ?? [], drawn).length;
  const bingoAtMs = timestampMillis(player.bingoAt);
  if (count === 0 || bingoAtMs === null) return null;
  return {
    uid: player.uid,
    uid6: player.uid.slice(0, 6),
    name: player.name,
    count,
    bingoAt: player.bingoAt,
    bingoAtMs,
  };
}

function applyTieOrder(entries, tieOrder) {
  const positions = new Map((tieOrder ?? []).map((uid, index) => [uid, index]));
  return [...entries].sort((a, b) => {
    if (a.bingoAtMs !== b.bingoAtMs) return a.bingoAtMs - b.bingoAtMs;
    const aPosition = positions.get(a.uid);
    const bPosition = positions.get(b.uid);
    if (aPosition !== undefined || bPosition !== undefined) return (aPosition ?? Number.MAX_SAFE_INTEGER) - (bPosition ?? Number.MAX_SAFE_INTEGER);
    return a.uid.localeCompare(b.uid);
  });
}

export function buildRanking({ drawn, players, prizes, tieOrder = [] }) {
  const scored = players.map((player) => scorePlayer(player, drawn)).filter(Boolean);
  const ordered = applyTieOrder(scored, tieOrder).map((entry, index) => ({ ...entry, rank: index + 1 }));

  // 景品カテゴリは維持するが、どちらのカテゴリも総合順位は初回ビンゴの先着順とする。
  const doubleWinners = ordered.filter((entry) => entry.count >= 2).slice(0, prizes.double);
  const doubleIds = new Set(doubleWinners.map(({ uid }) => uid));
  const singleWinners = ordered.filter(({ uid }) => !doubleIds.has(uid)).slice(0, prizes.single);
  const winners = [
    ...doubleWinners.map((entry) => ({ ...entry, category: "double" })),
    ...singleWinners.map((entry) => ({ ...entry, category: "single" })),
  ].sort((a, b) => a.rank - b.rank).map((entry, index) => ({ ...entry, rank: index + 1 }));
  const winnerIds = new Set(winners.map(({ uid }) => uid));
  const tieGroups = [];
  for (let start = 0; start < ordered.length;) {
    let end = start + 1;
    while (end < ordered.length && ordered[end].bingoAtMs === ordered[start].bingoAtMs) end += 1;
    const tiedEntries = ordered.slice(start, end);
    if (tiedEntries.length > 1 && tiedEntries.some(({ uid }) => winnerIds.has(uid))) {
      tieGroups.push({
        key: `bingoAt:${ordered[start].bingoAtMs}`,
        uids: tiedEntries.map(({ uid }) => uid),
        at: ordered[start].bingoAt,
      });
    }
    start = end;
  }
  return { ordered, winners, excluded: ordered.filter(({ uid }) => !winnerIds.has(uid)), tieGroups };
}

export function announcementQueue(winners) {
  return [...winners].sort((a, b) => a.rank - b.rank);
}
