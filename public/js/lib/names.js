export function normalizeName(value) {
  return String(value ?? "").trim();
}

export function validateName(value) {
  const name = normalizeName(value);
  if (!name) return { name, error: "名前を入力してください。" };
  if (name.length > 20) return { name, error: "名前は20文字以下にしてください。" };
  return { name, error: null };
}
