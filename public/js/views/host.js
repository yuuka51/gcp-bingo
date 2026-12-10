import { subscribePlayers } from "../data/players.js";
import {
  announceResult, closeRoom, drawTopic, finishDrawing, saveRoomSettings,
  startRoom, subscribeRoom,
} from "../data/rooms.js";
import { announcementQueue, buildRanking, CATEGORY_LABELS } from "../lib/ranking.js";
import { validatePrizes } from "../lib/prizes.js";
import { calculateTimekeeper, formatDuration } from "../lib/timekeeper.js";
import { clear, formatTime, h, section } from "../ui/dom.js";
import { qrView } from "../ui/qr.js";
import { showToast } from "../ui/toast.js";

function topicIcon(topic) {
  const image = h("img", { src: `/icons/${encodeURIComponent(topic?.iconKey ?? "")}.svg`, alt: topic?.name ? `${topic.name}のアイコン` : "サービスアイコン" });
  image.addEventListener("error", () => { image.src = "/icons/placeholder.svg"; }, { once: true });
  return image;
}

function leaderboard(entries) {
  const container = h("section", { className: "leaderboard" }, h("h1", {}, "ランキング発表"));
  if (!entries.length) container.append(h("p", {}, "最初の発表をお待ちください"));
  const latest = entries.at(-1);
  // 発表済みの賞だけを、ダブルビンゴ以上賞を上にして賞ごとに1位から並べる
  for (const category of ["double", "single"]) {
    const items = entries.filter((entry) => entry.category === category).sort((a, b) => a.rank - b.rank);
    if (!items.length) continue;
    const group = h("div", { className: `leaderboard-group ${category}` }, h("h2", {}, CATEGORY_LABELS[category]));
    for (const entry of items) {
      const classes = [entry === latest ? "latest" : "", entry.rank === 1 ? "first-place" : ""].filter(Boolean).join(" ");
      group.append(h("article", { className: classes },
        h("span", { className: "rank" }, `${entry.rank}位`), h("strong", {}, entry.name), h("small", {}, entry.uid6)));
    }
    container.append(group);
  }
  return container;
}

export function renderHost(root, { db, user, roomId }) {
  let room = null;
  let roomLoaded = false;
  let players = [];
  // 初回の参加者取得前に集計・終了すると、参加者ゼロで順位を作ってしまう
  let playersLoaded = false;
  let timer = null;
  let talkTimer = null;
  let talkDeadline = null;
  let hasAggregated = false;
  const cleanup = [];

  cleanup.push(subscribeRoom(db, roomId, (value) => { roomLoaded = true; room = value; draw(); }, (error) => showToast(error.message, "error")));
  cleanup.push(subscribePlayers(db, roomId, (value) => { players = value; playersLoaded = true; draw(); }, (error) => {
    if (room?.hostUid === user.uid) showToast(error.message, "error");
  }));

  function timekeeperView() {
    const wrapper = h("section", { className: "timekeeper panel" });
    function update() {
      const value = calculateTimekeeper({ schedule: room.schedule, status: room.status, rankingStartedAt: room.rankingStartedAt, drawnCount: room.drawn.length });
      wrapper.className = `timekeeper panel ${value.warning}`;
      clear(wrapper).append(
        h("div", {}, h("small", {}, "現在"), h("strong", {}, value.phase)),
        h("div", {}, h("small", {}, "フェーズ残り"), h("strong", {}, formatDuration(value.phaseRemainingMs ?? 0))),
        h("div", {}, h("small", {}, "全体残り"), h("strong", {}, formatDuration(value.totalRemainingMs))),
        h("div", {}, h("small", {}, "抽選"), h("strong", {}, `${room.drawn.length} / 目安${value.targetDraws}回`)),
      );
      if (value.exceedsPlan) wrapper.append(h("p", { className: "error" }, "30分を超える見込みです"));
      if (value.shouldSuggestRanking) wrapper.append(h("p", { className: "notice" }, "抽選時間が終了しました。ランキングへ進むことを検討してください。"));
    }
    update();
    clearInterval(timer);
    timer = setInterval(update, 1000);
    return wrapper;
  }

  function preparation() {
    const schedule = room.schedule;
    const intro = h("input", { type: "number", min: 0, value: schedule.introMin });
    const drawMin = h("input", { type: "number", min: 1, value: schedule.drawMin });
    const ranking = h("input", { type: "number", min: 1, value: schedule.rankingMin });
    const buffer = h("input", { type: "number", min: 0, value: schedule.bufferMin });
    const double = h("input", { type: "number", min: 1, step: 1, value: room.prizes.double });
    const single = h("input", { type: "number", min: 1, step: 1, value: room.prizes.single });
    const start = h("button", {
      type: "button", onclick: async () => {
        const values = { double: Number(double.value), single: Number(single.value) };
        const checked = validatePrizes(values);
        if (!checked.valid) return showToast(checked.errors.join(" "), "warning");
        const nextSchedule = { startedAt: null, introMin: Number(intro.value), drawMin: Number(drawMin.value), rankingMin: Number(ranking.value), bufferMin: Number(buffer.value) };
        if ([nextSchedule.introMin, nextSchedule.drawMin, nextSchedule.rankingMin, nextSchedule.bufferMin].some((value) => !Number.isInteger(value) || value < 0) || nextSchedule.drawMin < 1 || nextSchedule.rankingMin < 1) return showToast("時間配分を確認してください。", "warning");
        try {
          await saveRoomSettings(db, roomId, nextSchedule, values);
          await startRoom(db, roomId);
        } catch (error) { showToast(error.message, "error"); }
      }
    }, "開始");

    return h("div", { className: "host-grid" },
      section("参加用QR", qrView(`${location.origin}/#/play/${roomId}`)),
      section("開始設定",
        h("div", { className: "form-grid" },
          h("label", {}, "導入・入室（分）", intro), h("label", {}, "抽選（分）", drawMin), h("label", {}, "発表（分）", ranking), h("label", {}, "予備（分）", buffer),
          h("label", {}, "ダブル以上賞", double), h("label", {}, "ビンゴ賞", single)),
        h("p", {}, `現在の参加者: ${players.length}人`), start));
  }

  function playerLists() {
    const participants = h("div", { className: "compact-list" }, ...players.map((player) => h("p", {}, `${player.name} (${player.uid.slice(0, 6)})`)));
    const achieved = players.filter((player) => (player.bingoCount ?? 0) > 0).sort((a, b) => (a.bingoAt?.seconds ?? Infinity) - (b.bingoAt?.seconds ?? Infinity));
    const winners = h("div", { className: "compact-list" }, ...achieved.map((player) => h("p", {}, `${player.name} (${player.uid.slice(0, 6)}) ${player.bingoCount}列 ${formatTime(player.bingoAt)}`)));
    return h("div", { className: "host-columns" }, section(`参加者 ${players.length}人`, participants), section(`達成者 ${achieved.length}人`, winners));
  }

  function progress() {
    const topicMap = new Map(room.topics.map((topic) => [topic.id, topic]));
    const latest = topicMap.get(room.drawn.at(-1));
    const result = latest ? h("section", { className: "draw-result panel" }, topicIcon(latest),
      h("div", {}, h("small", {}, `${room.drawn.length}回目`), h("h1", {}, latest.name), h("p", {}, latest.desc ?? ""))) : null;
    // 途中参加者のために、最新の抽選結果と参加用QRを画面上部に並べて常に見えるようにする
    const stage = h("div", { className: `stage${latest ? "" : " qr-only"}` }, result,
      h("section", { className: "panel stage-qr" }, h("h2", {}, "参加はこちら"), qrView(`${location.origin}/#/play/${roomId}`, { size: 200 })));
    const drawButton = h("button", {
      type: "button", disabled: room.drawn.length >= room.topics.length, onclick: async () => {
        drawButton.disabled = true;
        try { await drawTopic(db, roomId); } catch (error) { showToast(error.message, "error"); drawButton.disabled = false; }
      }
    }, "抽選");
    const talkDisplay = h("strong", { className: "talk-countdown" }, "1:00");
    const updateTalk = () => {
      const remaining = Math.max(0, (talkDeadline ?? Date.now() + 60_000) - Date.now());
      talkDisplay.textContent = formatDuration(remaining);
      if (talkDeadline && remaining === 0) {
        clearInterval(talkTimer);
        talkDeadline = null;
        showToast("紹介トークの1分が経過しました。", "warning");
      }
    };
    if (talkDeadline) {
      updateTalk();
      talkTimer = setInterval(updateTalk, 250);
    }
    const talkButton = h("button", {
      type: "button", className: "secondary", onclick: () => {
        clearInterval(talkTimer);
        talkDeadline = Date.now() + 60_000;
        updateTalk();
        talkTimer = setInterval(updateTalk, 250);
      }
    }, "1分トーク開始");
    const finish = h("button", {
      type: "button", className: "danger-button", onclick: async () => {
        if (!confirm("抽選を終了しますか？終了後は穴を開けられません。")) return;
        try { await finishDrawing(db, roomId); } catch (error) { showToast(error.message, "error"); }
      }
    }, "抽選終了");
    const achieved = players.filter((player) => (player.bingoCount ?? 0) > 0).length;
    const suggestion = achieved >= room.prizes.double + room.prizes.single ? h("p", { className: "notice" }, "景品数に達しました。抽選終了を検討してください。") : null;
    const history = h("div", { className: "drawn-list" }, ...[...room.drawn].reverse().map((id, reverseIndex) => {
      const topic = topicMap.get(id);
      return h("article", { className: "drawn-item" }, topicIcon(topic), h("div", {}, h("strong", {}, `${room.drawn.length - reverseIndex}. ${topic?.name ?? id}`), h("p", {}, topic?.desc ?? "")));
    }));
    return h("div", {}, stage, h("div", { className: "button-row center" }, drawButton, talkButton, talkDisplay, finish), suggestion, timekeeperView(), section("抽選済み", history), playerLists());
  }

  function ranking() {
    if (!hasAggregated) {
      return section("ランキング集計", h("p", {}, "抽選結果と全参加者のカードを再検証して順位を作成します。"), h("button", { type: "button", disabled: !playersLoaded, onclick: () => { hasAggregated = true; draw(); } }, playersLoaded ? "集計" : "参加者を読み込み中..."));
    }
    const storageKey = `gcpbingo:tie:${roomId}`;
    let saved;
    try { saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}"); } catch { saved = {}; }
    let outcome = buildRanking({ drawn: room.drawn, players, prizes: room.prizes, tieOrder: saved.order ?? [] });
    if (!saved.order?.length) saved.order = outcome.ordered.map(({ uid }) => uid);
    saved.resolved ??= [];
    outcome = buildRanking({ drawn: room.drawn, players, prizes: room.prizes, tieOrder: saved.order });
    const unresolved = outcome.tieGroups.filter(({ key }) => !saved.resolved.includes(key));

    function persistAndDraw() {
      localStorage.setItem(storageKey, JSON.stringify(saved));
      draw();
    }

    const ties = h("div");
    for (const group of outcome.tieGroups) {
      const rows = h("div", { className: "tie-group" }, h("h3", {}, `${CATEGORY_LABELS[group.category]} 同時刻のためじゃんけん: ${formatTime(group.at)}`));
      group.uids.forEach((uid, index) => {
        const entry = outcome.ordered.find((item) => item.uid === uid);
        rows.append(h("div", { className: "tie-row" }, h("span", {}, `${entry.name} (${entry.uid6})`),
          h("button", {
            type: "button", className: "small", disabled: index === 0, onclick: () => {
              const current = saved.order.indexOf(uid); const previousUid = group.uids[index - 1]; const previous = saved.order.indexOf(previousUid);
              [saved.order[current], saved.order[previous]] = [saved.order[previous], saved.order[current]];
              saved.resolved = saved.resolved.filter((key) => key !== group.key); persistAndDraw();
            }
          }, "↑"),
          h("button", {
            type: "button", className: "small", disabled: index === group.uids.length - 1, onclick: () => {
              const current = saved.order.indexOf(uid); const nextUid = group.uids[index + 1]; const next = saved.order.indexOf(nextUid);
              [saved.order[current], saved.order[next]] = [saved.order[next], saved.order[current]];
              saved.resolved = saved.resolved.filter((key) => key !== group.key); persistAndDraw();
            }
          }, "↓")));
      });
      rows.append(h("button", {
        type: "button", className: saved.resolved.includes(group.key) ? "secondary" : "", onclick: () => {
          if (!saved.resolved.includes(group.key)) saved.resolved.push(group.key);
          persistAndDraw();
        }
      }, saved.resolved.includes(group.key) ? "解消済み" : "じゃんけん結果を確定"));
      ties.append(rows);
    }

    const queue = announcementQueue(outcome.winners);
    const published = room.result?.entries ?? [];
    const next = queue[published.length];
    const announce = h("button", {
      type: "button", disabled: unresolved.length > 0 || !next, onclick: async () => {
        try { await announceResult(db, roomId, { rank: next.rank, category: next.category, uid6: next.uid6, name: next.name }); } catch (error) { showToast(error.message, "error"); }
      }
    }, next ? `次を発表 (${published.length + 1}/${queue.length})` : "発表完了");
    const board = leaderboard(published);
    const fullscreen = h("button", { type: "button", className: "secondary", onclick: () => board.requestFullscreen?.() }, "リーダーボードを全画面表示");
    const close = h("button", {
      type: "button", className: "danger-button", disabled: !playersLoaded || published.length < queue.length, onclick: async () => {
        try { await closeRoom(db, roomId); } catch (error) { showToast(error.message, "error"); }
      }
    }, "ルームを終了");
    const rankingList = (category, entries) => h("div", {}, h("h3", {}, CATEGORY_LABELS[category]),
      entries.length ? h("ol", { className: "ranking-list" }, ...entries.map((entry) => h("li", {},
        `${entry.rank}位: ${entry.name} (${entry.uid6}) — ${category === "double" ? `2列目 ${formatTime(entry.doubleAt)}` : `初回ビンゴ ${formatTime(entry.bingoAt)}`} / 現在${entry.count}列`))) : h("p", {}, "該当者なし"));
    // 発表前に結果が見えないよう、集計結果はリーダーボードの下に畳んでおく
    const summary = h("details", { className: "panel ranking-summary" }, h("summary", {}, "集計結果を表示（発表前のネタバレ注意）"),
      rankingList("single", outcome.singleWinners), rankingList("double", outcome.doubleWinners));
    return h("div", {}, h("div", { className: "button-row center" }, announce, fullscreen, close), board,
      outcome.tieGroups.length ? section(`同順位の解消（未解消${unresolved.length}組）`, ties) : null, summary);
  }

  function draw() {
    clearInterval(timer);
    clearInterval(talkTimer);
    clear(root);
    if (!roomLoaded) return root.append(h("p", { className: "loading" }, "ルームを読み込み中..."));
    if (!room) return root.append(section("ルームが見つかりません", h("a", { href: "#/" }, "トップへ戻る")));
    if (room.hostUid !== user.uid) return root.append(section("ホスト権限がありません", h("p", {}, "このルームを作成したブラウザで開いてください。"), h("a", { href: `#/play/${roomId}` }, "参加者画面を開く")));
    root.append(h("div", { className: "host-title" }, h("div", {}, h("h1", {}, room.title), h("small", {}, `Room: ${roomId}`)), h("span", { className: "state" }, room.status)));
    if (room.status === "open") {
      root.append(h("div", { className: "button-row" }, h("button", {
        type: "button", className: "danger-button small", onclick: async () => {
          if (!confirm("イベントを中止してルームを終了しますか？再開はできません。")) return;
          try { await closeRoom(db, roomId); } catch (error) { showToast(error.message, "error"); }
        }
      }, "イベントを中止")));
    }
    if (room.status === "closed") root.append(leaderboard(room.result?.entries ?? []));
    else if (room.status === "ranking") root.append(ranking());
    else if (!room.schedule?.startedAt) root.append(preparation());
    else root.append(progress());
  }

  draw();
  return () => { clearInterval(timer); clearInterval(talkTimer); cleanup.forEach((stop) => stop()); };
}
