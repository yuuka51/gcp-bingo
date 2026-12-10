import { completedLines } from "./bingo.js";

export const CATEGORY_LABELS = Object.freeze({ double: "ダブルビンゴ以上賞", single: "ビンゴ賞" });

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
  // doubleAt がない旧データは、初回ビンゴの時刻で代用する
  const doubleAt = count >= 2 ? (player.doubleAt ?? player.bingoAt) : null;
  const doubleAtMs = count >= 2 ? (timestampMillis(player.doubleAt) ?? bingoAtMs) : null;
  return {
    uid: player.uid,
    uid6: player.uid.slice(0, 6),
    name: player.name,
    count,
    bingoAt: player.bingoAt,
    bingoAtMs,
    doubleAt,
    doubleAtMs,
  };
}

const CATEGORY_TIME = {
  double: { ms: "doubleAtMs", at: "doubleAt" },
  single: { ms: "bingoAtMs", at: "bingoAt" },
};

function applyTieOrder(entries, tieOrder, timeKey) {
  const positions = new Map((tieOrder ?? []).map((uid, index) => [uid, index]));
  return [...entries].sort((a, b) => {
    if (a[timeKey] !== b[timeKey]) return a[timeKey] - b[timeKey];
    const aPosition = positions.get(a.uid);
    const bPosition = positions.get(b.uid);
    if (aPosition !== undefined || bPosition !== undefined) return (aPosition ?? Number.MAX_SAFE_INTEGER) - (bPosition ?? Number.MAX_SAFE_INTEGER);
    return a.uid.localeCompare(b.uid);
  });
}

function findTieGroups(category, ordered, limit) {
  const { ms, at } = CATEGORY_TIME[category];
  const groups = [];
  for (let start = 0; start < ordered.length;) {
    let end = start + 1;
    while (end < ordered.length && ordered[end][ms] === ordered[start][ms]) end += 1;
    // 賞の枠にかかる同時刻の組だけ、じゃんけんで解消する
    if (end - start > 1 && start < limit) {
      groups.push({
        // ダブル側の並べ替えでビンゴ賞の組の顔ぶれが変わることがあるため、参加者の集合もキーに含める
        key: `${category}:${ordered[start][ms]}:${ordered.slice(start, end).map(({ uid }) => uid).sort().join(",")}`,
        category,
        uids: ordered.slice(start, end).map(({ uid }) => uid),
        at: ordered[start][at],
      });
    }
    start = end;
  }
  return groups;
}

// ダブルビンゴ以上賞とビンゴ賞は別枠で順位を付ける。
// - ダブルビンゴ以上賞: 2列以上の人を、2列目が揃った時刻 (doubleAt) の先着順に並べる
// - ビンゴ賞: ダブル以上賞に入らなかった人 (枠を超えたダブル達成者を含む) を、初回ビンゴ時刻 (bingoAt) の先着順に並べる
export function buildRanking({ drawn, players, prizes, tieOrder = [] }) {
  const scored = players.map((player) => scorePlayer(player, drawn)).filter(Boolean);
  const doubleOrdered = applyTieOrder(scored.filter(({ count }) => count >= 2), tieOrder, "doubleAtMs");
  const doubleWinners = doubleOrdered.slice(0, prizes.double).map((entry, index) => ({ ...entry, category: "double", rank: index + 1 }));
  const doubleIds = new Set(doubleWinners.map(({ uid }) => uid));
  const singleOrdered = applyTieOrder(scored.filter(({ uid }) => !doubleIds.has(uid)), tieOrder, "bingoAtMs");
  const singleWinners = singleOrdered.slice(0, prizes.single).map((entry, index) => ({ ...entry, category: "single", rank: index + 1 }));
  const winners = [...doubleWinners, ...singleWinners];
  const winnerIds = new Set(winners.map(({ uid }) => uid));
  const tieGroups = [
    ...findTieGroups("double", doubleOrdered, prizes.double),
    ...findTieGroups("single", singleOrdered, prizes.single),
  ];
  return {
    ordered: applyTieOrder(scored, tieOrder, "bingoAtMs"),
    doubleWinners,
    singleWinners,
    winners,
    excluded: scored.filter(({ uid }) => !winnerIds.has(uid)),
    tieGroups,
  };
}

// ビンゴ賞を下位から1位まで発表し、最後にダブルビンゴ以上賞を下位から1位まで発表する
export function announcementQueue(winners) {
  const byCategory = (category) => winners.filter((entry) => entry.category === category).sort((a, b) => b.rank - a.rank);
  return [...byCategory("single"), ...byCategory("double")];
}
