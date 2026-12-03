export const DEFAULT_PRIZES = Object.freeze({ double: 5, single: 15 });
export const MIN_TOTAL_PRIZES = 20;

export function validatePrizes(value) {
  const double = Number(value?.double);
  const single = Number(value?.single);
  const errors = [];
  if (!Number.isInteger(double) || double < 0) errors.push("ダブルビンゴ以上賞は0以上の整数にしてください。");
  if (!Number.isInteger(single) || single < 0) errors.push("ビンゴ賞は0以上の整数にしてください。");
  const total = Number.isInteger(double) && Number.isInteger(single) ? double + single : 0;
  if (total < MIN_TOTAL_PRIZES) errors.push(`景品が${MIN_TOTAL_PRIZES - total}個不足しています。`);
  return { prizes: { double, single }, total, errors, valid: errors.length === 0 };
}
