import { createRoom } from "../data/rooms.js";
import { inspectTopics, pickTopics } from "../lib/topics.js";
import { clear, h, section } from "../ui/dom.js";
import { showToast } from "../ui/toast.js";

function topicIcon(topic) {
  const image = h("img", { src: `/icons/${encodeURIComponent(topic?.iconKey ?? "")}.svg`, alt: topic?.name ? `${topic.name}のアイコン` : "サービスアイコン", loading: "lazy" });
  image.addEventListener("error", () => { image.src = "/icons/placeholder.svg"; }, { once: true });
  return image;
}

export function renderHome(root, { db, user }) {
  clear(root);
  const title = h("input", { type: "text", maxlength: 80, value: "Google Cloud ビンゴ", required: true });
  const input = h("textarea", { rows: 12, spellcheck: false, placeholder: "お題JSONを貼り付けてください" });
  const file = h("input", { type: "file", accept: "application/json,.json" });
  const result = h("div", { className: "validation", ariaLive: "polite" });
  const preview = h("div", { className: "topic-preview" });
  const create = h("button", { type: "submit", disabled: true }, "ルームを作成");
  let validTopics = null;

  function validate() {
    const inspected = inspectTopics(input.value);
    validTopics = inspected.errors.length ? null : inspected.topics;
    create.disabled = !validTopics || !title.value.trim();
    clear(result).append(h("p", { className: inspected.errors.length ? "error" : "success" },
      inspected.errors.length ? inspected.errors.join(" / ") : `${inspected.topics.length}件、${inspected.size}バイト: 登録できます。`));
    clear(preview);
    for (const topic of inspected.topics.slice(0, 100)) {
      if (!topic?.name) continue;
      preview.append(h("article", { className: "topic-row" }, topicIcon(topic), h("div", {}, h("strong", {}, topic.name), h("p", {}, topic.desc ?? ""))));
    }
  }

  input.addEventListener("input", validate);
  title.addEventListener("input", validate);
  file.addEventListener("change", async () => {
    const selected = file.files?.[0];
    if (!selected) return;
    input.value = await selected.text();
    validate();
  });

  const sample = h("button", { type: "button", className: "secondary", onclick: async () => {
    try {
      input.value = await fetch("/samples/topics.sample.json").then((response) => {
        if (!response.ok) throw new Error("サンプルを読み込めません。");
        return response.text();
      });
      validate();
    } catch (error) {
      showToast(error.message, "error");
    }
  } }, "サンプル30件を読み込む");

  let pool = null;
  const pick = h("button", { type: "button", className: "secondary", onclick: async () => {
    try {
      pool ??= await fetch("/samples/topics.pool.json").then((response) => {
        if (!response.ok) throw new Error("お題プールを読み込めません。");
        return response.json();
      });
      input.value = JSON.stringify(pickTopics(pool), null, 2);
      pick.textContent = "再抽選";
      validate();
    } catch (error) {
      showToast(error.message, "error");
    }
  } }, "プールから30件を抽選");

  const form = h("form", { onsubmit: async (event) => {
    event.preventDefault();
    if (!validTopics) return;
    create.disabled = true;
    try {
      const roomId = await createRoom(db, user.uid, { title: title.value.trim(), topics: validTopics });
      location.hash = `#/host/${roomId}`;
    } catch (error) {
      const message = error.code === "permission-denied"
        ? "このブラウザはルーム作成が許可されていません。下のUIDを運営に伝えて登録してください。"
        : `ルームを作成できません: ${error.message}`;
      showToast(message, "error");
      create.disabled = false;
    }
  } },
  h("label", {}, "ルーム名", title),
  h("label", {}, "お題JSON", input),
  h("div", { className: "button-row" }, pick, file, sample),
  result, create);

  root.append(
    h("div", { className: "hero" }, h("h1", {}, "Google Cloud ビンゴ"), h("p", {}, "お題を登録し、会場用のビンゴルームを作成します。")),
    section("ルーム作成", form),
    section("お題プレビュー", preview),
    h("p", { className: "notice" }, "ルームを作成できるのは、運営が登録したブラウザだけです。作成したブラウザの匿名UIDだけが、そのルームを操作できます。サイトデータは消去しないでください。"),
    h("p", { className: "notice" }, "このブラウザのUID: ", h("code", {}, user.uid)),
  );
  return () => {};
}
