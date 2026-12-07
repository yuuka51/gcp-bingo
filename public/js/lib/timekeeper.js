export const DEFAULT_SCHEDULE = Object.freeze({ introMin: 3, drawMin: 15, rankingMin: 10, bufferMin: 2 });

function millis(value) {
  if (!value) return null;
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value.toMillis === "function") return value.toMillis();
  if (typeof value.seconds === "number") return value.seconds * 1000;
  return null;
}

export function calculateTimekeeper({ schedule, status = "open", rankingStartedAt = null, drawnCount = 0, now = Date.now() }) {
  const startedAt = millis(schedule?.startedAt);
  const config = { ...DEFAULT_SCHEDULE, ...schedule };
  const totalMin = config.introMin + config.drawMin + config.rankingMin + config.bufferMin;
  if (!startedAt) {
    return { started: false, phase: "準備", elapsedMs: 0, totalRemainingMs: totalMin * 60_000, targetDraws: config.drawMin, warning: "normal" };
  }

  const elapsedMs = Math.max(0, now - startedAt);
  const introEnd = config.introMin * 60_000;
  const drawEnd = (config.introMin + config.drawMin) * 60_000;
  const totalEnd = totalMin * 60_000;
  let phase;
  let phaseRemainingMs;

  if (status === "closed") {
    phase = "終了";
    phaseRemainingMs = 0;
  } else if (status === "ranking") {
    phase = "ランキング・景品発表";
    const rankingStart = millis(rankingStartedAt) ?? startedAt + drawEnd;
    phaseRemainingMs = Math.max(0, config.rankingMin * 60_000 - (now - rankingStart));
  } else if (elapsedMs < introEnd) {
    phase = "導入・入室";
    phaseRemainingMs = introEnd - elapsedMs;
  } else {
    phase = "抽選";
    phaseRemainingMs = Math.max(0, drawEnd - elapsedMs);
  }

  const overrunMs = Math.max(0, elapsedMs - (status === "ranking" ? drawEnd + config.rankingMin * 60_000 : drawEnd));
  const bufferRemainingMs = Math.max(0, config.bufferMin * 60_000 - overrunMs);
  const averageDrawMs = drawnCount > 0 ? Math.max(1, elapsedMs - introEnd) / drawnCount : 60_000;
  const estimatedDrawEnd = startedAt + introEnd + averageDrawMs * config.drawMin;
  const estimatedEnd = Math.max(startedAt + drawEnd, estimatedDrawEnd) + config.rankingMin * 60_000;
  const warning = phaseRemainingMs <= 2 * 60_000 ? "danger" : phaseRemainingMs <= 5 * 60_000 ? "warning" : "normal";

  return {
    started: true,
    phase,
    elapsedMs,
    phaseRemainingMs,
    totalRemainingMs: Math.max(0, totalEnd - elapsedMs),
    bufferRemainingMs,
    targetDraws: config.drawMin,
    estimatedEnd,
    exceedsPlan: estimatedEnd > startedAt + totalEnd,
    shouldSuggestRanking: status === "open" && elapsedMs >= drawEnd,
    warning,
  };
}

export function formatDuration(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
