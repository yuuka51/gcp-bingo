import test from "node:test";
import assert from "node:assert/strict";
import { buildFirebaseConfigModule } from "../../scripts/write-firebase-config.mjs";

const valid = {
  apiKey: "test-api-key",
  authDomain: "demo-project.firebaseapp.com",
  projectId: "demo-project",
  storageBucket: "demo-project.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef",
};

test("writes an ES module with the Firebase web config", async () => {
  const source = buildFirebaseConfigModule(JSON.stringify(valid), "demo-project");
  const url = `data:text/javascript,${encodeURIComponent(source)}`;
  const { firebaseConfig } = await import(url);
  assert.deepEqual(firebaseConfig, valid);
});

test("accepts the optional measurementId", () => {
  const source = buildFirebaseConfigModule(JSON.stringify({ ...valid, measurementId: "G-TEST" }));
  assert.match(source, /"measurementId": "G-TEST"/);
});

test("rejects invalid, incomplete or placeholder configs", () => {
  assert.throws(() => buildFirebaseConfigModule("not json"), /JSON/);
  assert.throws(() => buildFirebaseConfigModule("[]"), /オブジェクト/);
  assert.throws(() => buildFirebaseConfigModule(JSON.stringify({ ...valid, appId: "" })), /appId/);
  assert.throws(() => buildFirebaseConfigModule(JSON.stringify({ ...valid, apiKey: "YOUR_FIREBASE_WEB_API_KEY" })), /プレースホルダー/);
  assert.throws(() => buildFirebaseConfigModule(JSON.stringify({ ...valid, extra: "x" })), /想定外/);
});

test("rejects a config for a different project", () => {
  assert.throws(() => buildFirebaseConfigModule(JSON.stringify(valid), "other-project"), /一致しません/);
});

test("escapes values so they cannot break out of the module", async () => {
  const tricky = { ...valid, apiKey: '";alert(1);//' };
  const source = buildFirebaseConfigModule(JSON.stringify(tricky));
  const { firebaseConfig } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
  assert.equal(firebaseConfig.apiKey, tricky.apiKey);
});
