export const DEFAULT_PRIZES = Object.freeze({ double: 5, single: 15 });

export function validatePrizes(value) {
  const double = Number(value?.double);
  const single = Number(value?.single);
  const errors = [];
  if (!Number.isInteger(double) || double < 1) errors.push("ダブルビンゴ以上賞は1以上の整数にしてください。");
  if (!Number.isInteger(single) || single < 1) errors.push("ビンゴ賞は1以上の整数にしてください。");
  const total = Number.isInteger(double) && Number.isInteger(single) ? double + single : 0;
  return { prizes: { double, single }, total, errors, valid: errors.length === 0 };
}
