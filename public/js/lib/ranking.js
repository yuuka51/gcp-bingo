import { completedLines, FREE } from "./bingo.js";

function scorePlayer(player, drawn) {
  const drawRound = new Map(drawn.map((id, index) => [id, index + 1]));
  const lines = completedLines(player.card, player.marked ?? [], drawn);
  const completionRounds = lines
    .map((line) => Math.max(...line.map((index) => player.card[index] === FREE ? 0 : drawRound.get(player.card[index]) ?? Infinity)))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  if (!completionRounds.length) return null;
  return {
    uid: player.uid,
    uid6: player.uid.slice(0, 6),
    name: player.name,
    count: completionRounds.length,
    reach: completionRounds.at(-1),
  };
}

function applyTieOrder(entries, tieOrder) {
  const positions = new Map((tieOrder ?? []).map((uid, index) => [uid, index]));
  return [...entries].sort((a, b) => {
    if (a.count !== b.count) return b.count - a.count;
    if (a.reach !== b.reach) return a.reach - b.reach;
    const aPosition = positions.get(a.uid);
    const bPosition = positions.get(b.uid);
    if (aPosition !== undefined || bPosition !== undefined) return (aPosition ?? Number.MAX_SAFE_INTEGER) - (bPosition ?? Number.MAX_SAFE_INTEGER);
    return a.uid.localeCompare(b.uid);
  });
}

export function buildRanking({ drawn, players, prizes, tieOrder = [] }) {
  const scored = players.map((player) => scorePlayer(player, drawn)).filter(Boolean);
  const ordered = applyTieOrder(scored, tieOrder);
  const prizeBoundary = prizes.double + prizes.single;
  const tieGroups = [];
  for (let start = 0; start < ordered.length;) {
    let end = start + 1;
    while (end < ordered.length && ordered[end].count === ordered[start].count && ordered[end].reach === ordered[start].reach) end += 1;
    if (end - start > 1 && start < prizeBoundary) {
      tieGroups.push({ key: `${ordered[start].count}:${ordered[start].reach}`, uids: ordered.slice(start, end).map(({ uid }) => uid), count: ordered[start].count, reach: ordered[start].reach });
    }
    start = end;
  }

  const doubleWinners = ordered.filter((entry) => entry.count >= 2).slice(0, prizes.double);
  const doubleIds = new Set(doubleWinners.map(({ uid }) => uid));
  const singleWinners = ordered.filter(({ uid }) => !doubleIds.has(uid)).slice(0, prizes.single);
  const winners = [
    ...doubleWinners.map((entry, index) => ({ ...entry, category: "double", rank: index + 1 })),
    ...singleWinners.map((entry, index) => ({ ...entry, category: "single", rank: index + 1 })),
  ];
  const winnerIds = new Set(winners.map(({ uid }) => uid));
  return { ordered, winners, excluded: ordered.filter(({ uid }) => !winnerIds.has(uid)), tieGroups };
}

export function announcementQueue(winners) {
  const category = (name) => winners.filter((entry) => entry.category === name).sort((a, b) => b.rank - a.rank);
  return [...category("single"), ...category("double")];
}
