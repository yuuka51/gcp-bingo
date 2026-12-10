import { subscribeBingoEvents } from "../data/events.js";
import { joinRoom, markCell, subscribePlayer } from "../data/players.js";
import { subscribeRoom } from "../data/rooms.js";
import { countBingos, FREE } from "../lib/bingo.js";
import { CATEGORY_LABELS } from "../lib/ranking.js";
import { validateName } from "../lib/names.js";
import { launchConfetti } from "../ui/confetti.js";
import { clear, h } from "../ui/dom.js";
import { showToast } from "../ui/toast.js";

function icon(topic) {
  const label = topic?.name ? `${topic.name}のアイコン` : "サービスアイコン";
  const image = h("img", { src: `/icons/${encodeURIComponent(topic?.iconKey ?? "")}.svg`, alt: label, loading: "lazy" });
  image.addEventListener("error", () => { image.src = "/icons/placeholder.svg"; }, { once: true });
  return image;
}

function rulesView() {
  return h("section", { className: "panel game-rules", ariaLabel: "ゲームルール" },
    h("h2", {}, "ルール"),
    h("ol", {},
      h("li", {}, "抽選されたサービスのマスを、自分でタップして開けます。"),
      h("li", {}, "タップしていないマスは、抽選済みでもビンゴ判定に入りません。"),
      h("li", {}, "縦・横・斜めの1列が揃うとビンゴです。中央のFREEは最初から開いています。"),
      h("li", {}, "賞は「ビンゴ賞」と「ダブルビンゴ以上賞」の別枠です。ビンゴ賞は最初の1列、ダブルビンゴ以上賞は2列目が揃った時刻の先着順です。"),
      h("li", {}, "ランキングは抽選終了後に、ビンゴ賞、ダブルビンゴ以上賞の順に発表します。最後まで同じブラウザを使ってください。")));
}

export function renderPlay(root, { db, user, roomId }) {
  let room = null;
  let roomLoaded = false;
  let player = null;
  let activeTab = "card";
  let stopEvents = () => { };
  let eventSubscriptionStarted = false;

  const stopRoom = subscribeRoom(db, roomId, (value) => { roomLoaded = true; room = value; draw(); }, (error) => showToast(error.message, "error"));
  const stopPlayer = subscribePlayer(db, roomId, user.uid, (value) => {
    player = value;
    if (player?.joinedAt && !eventSubscriptionStarted) {
      eventSubscriptionStarted = true;
      stopEvents = subscribeBingoEvents(db, roomId, player.joinedAt, (event) => {
        if (event.uid !== user.uid) showToast(`${event.playerName}さんがビンゴ!`, "success", 5000);
      }, (error) => showToast(error.message, "error"));
    }
    draw();
  }, (error) => showToast(error.message, "error"));

  function tabs() {
    return h("nav", { className: "tabs", ariaLabel: "参加者画面" },
      ...[["card", "カード"], ["drawn", "抽選済み"], ["ranking", "ランキング"]]
        .filter(([key]) => key !== "ranking" || room.status !== "open")
        .map(([key, label]) => h("button", { type: "button", className: activeTab === key ? "active" : "", onclick: () => { activeTab = key; draw(); } }, label)));
  }

  function cardView() {
    const topicMap = new Map(room.topics.map((topic) => [topic.id, topic]));
    const marked = new Set(player.marked ?? []);
    const drawn = new Set(room.drawn);
    const count = countBingos(player.card, marked, drawn);
    const status = count === 0 ? "まだビンゴはありません" : count === 1 ? "ビンゴ!" : count === 2 ? "ダブルビンゴ!" : `${count}列ビンゴ!`;
    const grid = h("div", { className: "bingo-card" });
    player.card.forEach((topicId, index) => {
      if (topicId === FREE) {
        grid.append(h("button", { type: "button", className: "cell free open", disabled: true }, h("strong", {}, "FREE")));
        return;
      }
      const topic = topicMap.get(topicId);
      const isMarked = marked.has(index);
      const isDrawn = drawn.has(topicId);
      grid.append(h("button", {
        type: "button",
        className: `cell ${isMarked ? "open" : ""}`,
        disabled: room.status !== "open" || isMarked,
        onclick: async () => {
          if (!isDrawn) {
            showToast("このお題はまだ抽選されていません。", "warning");
            return;
          }
          try {
            const outcome = await markCell(db, room, player, index);
            if (outcome.firstBingo) launchConfetti();
          } catch (error) {
            showToast(error.message, "error");
          }
        },
      }, icon(topic), h("span", {}, topic?.name ?? topicId)));
    });
    return h("section", {}, h("p", { className: `bingo-status count-${count}` }, status), count > 0 ? h("p", {}, "順位と景品は最後に発表します!") : null, grid);
  }

  function drawnView() {
    const topicMap = new Map(room.topics.map((topic) => [topic.id, topic]));
    const list = h("div", { className: "drawn-list" });
    [...room.drawn].reverse().forEach((id, reverseIndex) => {
      const topic = topicMap.get(id);
      list.append(h("article", { className: "drawn-item" }, icon(topic), h("div", {}, h("strong", {}, `${room.drawn.length - reverseIndex}. ${topic?.name ?? id}`), h("p", {}, topic?.desc ?? ""))));
    });
    return list.childElementCount ? list : h("p", {}, "まだ抽選されていません。");
  }

  function rankingView() {
    const entries = room.result?.entries ?? [];
    if (!entries.length) return h("p", {}, "発表をお待ちください。");
    return h("div", {}, ...["double", "single"].map((category) => {
      const items = entries.filter((entry) => entry.category === category).sort((a, b) => a.rank - b.rank);
      if (!items.length) return null;
      return h("section", { className: "ranking-category" }, h("h3", {}, CATEGORY_LABELS[category]),
        h("ol", { className: "ranking-list" }, ...items.map((entry) => h("li", { className: entry.rank === 1 ? "first-place" : "" }, h("strong", {}, `${entry.rank}位`), ` ${entry.name} (${entry.uid6})`))));
    }));
  }

  function draw() {
    clear(root);
    if (!roomLoaded) {
      root.append(h("section", { className: "panel" }, h("h1", {}, "ルームを確認中...")));
      return;
    }
    if (!room) {
      root.append(h("section", { className: "panel" }, h("h1", {}, "ルームが見つかりません"), h("a", { href: "#/" }, "トップへ戻る")));
      return;
    }
    if (!player) {
      if (room.status !== "open") {
        root.append(h("section", { className: "panel" }, h("h1", {}, room.title), h("p", {}, "このルームへの入室は締め切られました。")));
        return;
      }
      const name = h("input", { maxlength: 20, autocomplete: "nickname", required: true });
      root.append(h("section", { className: "panel join" }, h("h1", {}, room.title), h("p", {}, "本名ではなくニックネームを入力してください。同じブラウザで最後まで続けてください。"),
        h("form", {
          onsubmit: async (event) => {
            event.preventDefault();
            const checked = validateName(name.value);
            if (checked.error) return showToast(checked.error, "warning");
            try { await joinRoom(db, room, user.uid, checked.name); } catch (error) { showToast(error.message, "error"); }
          }
        }, h("label", {}, "ニックネーム", name), h("button", { type: "submit" }, "入室する"))), rulesView());
      return;
    }
    const state = room.status === "open" ? "抽選中" : room.status === "ranking" ? "結果発表中" : "終了";
    root.append(h("div", { className: "player-header" }, h("div", {}, h("strong", {}, player.name), h("small", {}, `識別コード ${user.uid.slice(0, 6)}`)), h("span", { className: "state" }, state)), tabs());
    root.append(activeTab === "card" ? cardView() : activeTab === "drawn" ? drawnView() : rankingView(), rulesView());
  }

  draw();
  return () => { stopRoom(); stopPlayer(); stopEvents(); };
}
