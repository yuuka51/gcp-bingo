#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const chromeBinary = process.env.CHROME_BIN ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const appUrl = process.env.APP_URL ?? "http://127.0.0.1:5001";
const firestoreUrl = process.env.FIRESTORE_URL ?? "http://127.0.0.1:8080";
const projectId = "demo-gcp-bingo";
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

class Page {
  constructor(socket) {
    this.socket = socket;
    this.sequence = 0;
    this.pending = new Map();
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (!message.id || !this.pending.has(message.id)) return;
      const { resolve, reject } = this.pending.get(message.id);
      this.pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    };
  }

  static async connect(endpoint) {
    const socket = new WebSocket(endpoint.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    const page = new Page(socket);
    await page.call("Page.enable");
    await page.call("Runtime.enable");
    return page;
  }

  call(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.sequence;
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const response = await this.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.text);
    return response.result.value;
  }

  async navigate(url) {
    await this.call("Page.navigate", { url });
  }

  async waitFor(expression, description, attempts = 150) {
    for (let count = 0; count < attempts; count += 1) {
      if (await this.evaluate(expression)) return;
      await delay(100);
    }
    throw new Error(`Timed out waiting for ${description}`);
  }

  close() { this.socket.close(); }
}

async function chromeEndpoint(port, selector = (pages) => pages.find(({ type }) => type === "page")) {
  for (let count = 0; count < 50; count += 1) {
    try {
      const pages = await fetch(`http://127.0.0.1:${port}/json`).then((response) => response.json());
      const page = selector(pages);
      if (page) return page;
    } catch { }
    await delay(100);
  }
  throw new Error("Chrome DevTools endpoint is unavailable");
}

function stringValue(value) { return { stringValue: value }; }
function integerValue(value) { return { integerValue: String(value) }; }
function arrayValue(values) { return { arrayValue: { values } }; }

function documentUrl(path) {
  return `${firestoreUrl}/v1/projects/${projectId}/databases/(default)/documents/${path}`;
}

async function adminWrite(path, fields, masks = []) {
  const query = masks.map((field) => `updateMask.fieldPaths=${encodeURIComponent(field)}`).join("&");
  const response = await fetch(`${documentUrl(path)}${query ? `?${query}` : ""}`, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
  if (!response.ok) throw new Error(`Firestore admin write failed: ${response.status} ${await response.text()}`);
  return response.json();
}

async function readRoom(roomId) {
  const response = await fetch(documentUrl(`rooms/${roomId}`), { headers: { Authorization: "Bearer owner" } });
  if (!response.ok) throw new Error(`Room read failed: ${response.status}`);
  return response.json();
}

async function seedPlayers(roomId, topicIds, count = 20) {
  const cardIds = topicIds.slice(0, 24);
  const card = [...cardIds.slice(0, 12), "FREE", ...cardIds.slice(12)];
  const marked = Array.from({ length: 25 }, (_, index) => index).filter((index) => index !== 12);
  const timestamp = new Date().toISOString();
  await Promise.all(Array.from({ length: count }, (_, index) => {
    const uid = `player${String(index + 1).padStart(4, "0")}`;
    return adminWrite(`rooms/${roomId}/players/${uid}`, {
      name: stringValue(`Player ${index + 1}`),
      card: arrayValue(card.map(stringValue)),
      marked: arrayValue(marked.map(integerValue)),
      joinedAt: { timestampValue: timestamp },
      bingoAt: { timestampValue: timestamp },
      doubleAt: { timestampValue: timestamp },
      bingoCount: integerValue(12),
    });
  }));
}

await adminWrite("config/open", { note: stringValue("integration test") });

const profile = await mkdtemp(join(tmpdir(), "gcp-bingo-integration-"));
const port = 9231;
const chrome = spawn(chromeBinary, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--window-size=1280,900",
  `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank",
], { stdio: "ignore" });
const pages = [];

try {
  const host = await Page.connect(await chromeEndpoint(port));
  pages.push(host);
  await host.navigate(`${appUrl}/`);
  await host.waitFor(`document.body.innerText.includes('サンプル30件を読み込む')`, "home screen");
  await host.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent.includes('サンプル30件')).click()`);
  await host.waitFor(`document.querySelector('textarea')?.value.length > 100`, "sample topics");
  await host.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent === 'ルームを作成').click()`);
  await host.waitFor(`location.hash.startsWith('#/host/') && document.body.innerText.includes('開始設定')`, "host preparation");
  const roomId = await host.evaluate(`location.hash.split('/').at(-1)`);
  await host.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent === '開始').click()`);
  await host.waitFor(`document.body.innerText.includes('抽選終了')`, "drawing screen");

  const secondTarget = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(`${appUrl}/#/host/${roomId}`)}`, { method: "PUT" }).then((response) => response.json());
  const secondHost = await Page.connect(secondTarget);
  pages.push(secondHost);
  await secondHost.waitFor(`document.body.innerText.includes('抽選終了')`, "second host tab");
  await Promise.all([host, secondHost].map((page) => page.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent === '抽選').click()`)));

  for (let count = 0; count < 50; count += 1) {
    const room = await readRoom(roomId);
    if ((room.fields.drawn.arrayValue.values ?? []).length === 2) break;
    await delay(100);
    if (count === 49) throw new Error("Concurrent draws did not produce two results");
  }
  const room = await readRoom(roomId);
  const topicSource = JSON.parse(await readFile(new URL("../public/samples/topics.sample.json", import.meta.url), "utf8"));
  const topicIds = topicSource.map(({ id }) => id);
  await seedPlayers(roomId, topicIds);
  await adminWrite(`rooms/${roomId}`, { drawn: arrayValue(topicIds.map(stringValue)) }, ["drawn"]);
  await host.waitFor(`document.body.innerText.includes('参加者 20人')`, "20 seeded players");

  await host.evaluate(`window.confirm = () => true; [...document.querySelectorAll('button')].find((button) => button.textContent === '抽選終了').click()`);
  await host.waitFor(`[...document.querySelectorAll('button')].some((button) => button.textContent === '集計')`, "ranking aggregation action");
  await host.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent === '集計').click()`);
  await host.waitFor(`document.body.innerText.includes('集計結果')`, "ranking screen");
  // ダブルビンゴ以上賞とビンゴ賞(枠あふれ分)の両方に同時刻の組ができるため、未確定の組をすべて確定する
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const clicked = await host.evaluate(`(() => { const button = [...document.querySelectorAll('button')].find((item) => item.textContent === 'じゃんけん結果を確定'); button?.click(); return Boolean(button); })()`);
    if (!clicked) break;
    await delay(200);
  }
  await host.waitFor(`[...document.querySelectorAll('button')].some((button) => button.textContent.startsWith('次を発表') && !button.disabled)`, "resolved tie");

  for (let published = 0; published < 20; published += 1) {
    await host.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent.startsWith('次を発表')).click()`);
    await host.waitFor(`document.querySelectorAll('.leaderboard article').length === ${published + 1}`, `announcement ${published + 1}`);
  }
  const leakedHostControls = await host.evaluate(`[...document.querySelectorAll('.leaderboard button')].length`);
  if (leakedHostControls !== 0) throw new Error("Leaderboard contains host controls");
  await host.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent === 'ルームを終了').click()`);
  await host.waitFor(`document.body.innerText.includes('closed')`, "closed room");

  console.log(JSON.stringify({ roomId, concurrentDraws: 2, players: 20, announcements: 20, status: "passed" }));
} finally {
  for (const page of pages) page.close();
  chrome.kill("SIGTERM");
  if (chrome.exitCode === null) await new Promise((resolve) => chrome.once("exit", resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
