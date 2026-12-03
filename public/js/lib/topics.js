export const TOPIC_LIMITS = Object.freeze({
  minCount: 24,
  maxCount: 100,
  maxBytes: 256 * 1024,
  fields: Object.freeze({ id: 64, name: 80, desc: 200, iconKey: 64 }),
});

export class TopicValidationError extends Error {
  constructor(errors) {
    super(errors.join("\n"));
    this.name = "TopicValidationError";
    this.errors = errors;
  }
}

export function inspectTopics(input) {
  let topics;
  if (typeof input === "string") {
    try {
      topics = JSON.parse(input);
    } catch (error) {
      return { topics: [], size: new TextEncoder().encode(input).length, errors: [`JSONを解析できません: ${error.message}`] };
    }
  } else {
    topics = input;
  }

  const errors = [];
  if (!Array.isArray(topics)) {
    return { topics: [], size: 0, errors: ["JSONの最上位は配列にしてください。"] };
  }

  const serialized = JSON.stringify(topics);
  const size = new TextEncoder().encode(serialized).length;
  if (topics.length < TOPIC_LIMITS.minCount || topics.length > TOPIC_LIMITS.maxCount) {
    errors.push(`お題は${TOPIC_LIMITS.minCount}〜${TOPIC_LIMITS.maxCount}件にしてください。現在は${topics.length}件です。`);
  }
  if (size > TOPIC_LIMITS.maxBytes) {
    errors.push(`お題JSONは256 KiB以下にしてください。現在は${size}バイトです。`);
  }

  const ids = new Set();
  topics.forEach((topic, index) => {
    const label = `${index + 1}件目`;
    if (!topic || typeof topic !== "object" || Array.isArray(topic)) {
      errors.push(`${label}: オブジェクトではありません。`);
      return;
    }
    for (const [field, maxLength] of Object.entries(TOPIC_LIMITS.fields)) {
      const value = topic[field];
      if (typeof value !== "string" || value.length < 1) {
        errors.push(`${label}: ${field}は1文字以上の文字列にしてください。`);
      } else if (value.length > maxLength) {
        errors.push(`${label}: ${field}は${maxLength}文字以下にしてください。`);
      }
    }
    if (typeof topic.id === "string") {
      if (ids.has(topic.id)) errors.push(`${label}: id「${topic.id}」が重複しています。`);
      ids.add(topic.id);
    }
  });

  return { topics, size, errors };
}

export const PICK_COUNT = 30;

export function pickTopics(pool, count = PICK_COUNT, random = Math.random) {
  if (!Array.isArray(pool) || pool.length < count) {
    throw new Error(`お題プールは${count}件以上必要です。現在は${Array.isArray(pool) ? pool.length : 0}件です。`);
  }
  // 部分Fisher-Yatesで先頭count件だけ確定させ、プール全体の並べ替えを避ける
  const copy = [...pool];
  for (let index = 0; index < count; index += 1) {
    const target = index + Math.floor(random() * (copy.length - index));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy.slice(0, count);
}

export function parseTopics(input) {
  const result = inspectTopics(input);
  if (result.errors.length) throw new TopicValidationError(result.errors);
  return result.topics;
}
