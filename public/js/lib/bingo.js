export const FREE = "FREE";

export const LINES = Object.freeze([
  ...Array.from({ length: 5 }, (_, row) => Object.freeze(Array.from({ length: 5 }, (_, column) => row * 5 + column))),
  ...Array.from({ length: 5 }, (_, column) => Object.freeze(Array.from({ length: 5 }, (_, row) => row * 5 + column))),
  Object.freeze([0, 6, 12, 18, 24]),
  Object.freeze([4, 8, 12, 16, 20]),
]);

export function shuffled(values, random = Math.random) {
  const copy = [...values];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

export function createCard(topicIds, random = Math.random) {
  const unique = [...new Set(topicIds)];
  if (unique.length < 24) throw new Error("カード作成には24件以上のお題が必要です。");
  const selected = shuffled(unique, random).slice(0, 24);
  return [...selected.slice(0, 12), FREE, ...selected.slice(12)];
}

export function isOpenCell(card, index, marked, drawn) {
  if (index === 12 || card[index] === FREE) return true;
  return marked.has(index) && drawn.has(card[index]);
}

export function completedLines(card, markedIndexes, drawnTopicIds) {
  const marked = markedIndexes instanceof Set ? markedIndexes : new Set(markedIndexes);
  const drawn = drawnTopicIds instanceof Set ? drawnTopicIds : new Set(drawnTopicIds);
  return LINES.filter((line) => line.every((index) => isOpenCell(card, index, marked, drawn)));
}

export function countBingos(card, markedIndexes, drawnTopicIds) {
  return completedLines(card, markedIndexes, drawnTopicIds).length;
}
