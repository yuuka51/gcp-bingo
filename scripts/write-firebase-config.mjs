#!/usr/bin/env node
// CDで public/firebase-config.js を生成する。
// 環境変数 FIREBASE_WEB_CONFIG に、FirebaseコンソールのWebアプリ設定をJSONで渡す。
// 例: {"apiKey":"...","authDomain":"...","projectId":"...","storageBucket":"...","messagingSenderId":"...","appId":"..."}
import { writeFileSync } from "node:fs";

const REQUIRED_KEYS = ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId"];
const OPTIONAL_KEYS = ["measurementId"];

export function buildFirebaseConfigModule(raw, expectedProjectId) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("FIREBASE_WEB_CONFIG がJSONとして読めません");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("FIREBASE_WEB_CONFIG はJSONオブジェクトで指定してください");
  }
  const config = {};
  for (const key of [...REQUIRED_KEYS, ...OPTIONAL_KEYS]) {
    const value = parsed[key];
    if (value === undefined && OPTIONAL_KEYS.includes(key)) continue;
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`FIREBASE_WEB_CONFIG.${key} がありません`);
    }
    if (value.startsWith("YOUR_")) {
      throw new Error(`FIREBASE_WEB_CONFIG.${key} がプレースホルダーのままです`);
    }
    config[key] = value;
  }
  const unknown = Object.keys(parsed).filter((key) => !config[key]);
  if (unknown.length) {
    throw new Error(`FIREBASE_WEB_CONFIG に想定外のキーがあります: ${unknown.join(", ")}`);
  }
  if (expectedProjectId && config.projectId !== expectedProjectId) {
    throw new Error(`FIREBASE_WEB_CONFIG.projectId (${config.projectId}) が FIREBASE_PROJECT_ID (${expectedProjectId}) と一致しません`);
  }
  return `export const firebaseConfig = ${JSON.stringify(config, null, 2)};\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const output = process.argv[2];
  if (!output) {
    console.error("usage: write-firebase-config.mjs <output>");
    process.exit(2);
  }
  try {
    const source = buildFirebaseConfigModule(process.env.FIREBASE_WEB_CONFIG ?? "", process.env.FIREBASE_PROJECT_ID);
    writeFileSync(output, source);
    console.log(`wrote ${output}`);
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
