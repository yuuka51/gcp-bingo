import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { connectFirestoreEmulator, getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

let initialized;

function waitForUser(auth) {
  return new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      unsubscribe();
      resolve(user);
    }, reject);
  });
}

export async function initializeFirebaseServices() {
  if (initialized) return initialized;
  initialized = (async () => {
    let firebaseConfig;
    try {
      ({ firebaseConfig } = await import("../firebase-config.js"));
    } catch (error) {
      if (["localhost", "127.0.0.1"].includes(location.hostname)) {
        ({ firebaseConfig } = await import("../firebase-config.demo.js"));
      } else {
        const missing = new Error("Firebase設定がありません。public/firebase-config.example.js を public/firebase-config.js にコピーして設定してください。");
        missing.cause = error;
        throw missing;
      }
    }
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = getFirestore(app);
    if (["localhost", "127.0.0.1"].includes(location.hostname)) {
      connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
      connectFirestoreEmulator(db, "127.0.0.1", 8080);
    }
    if (!auth.currentUser) await signInAnonymously(auth);
    const user = auth.currentUser ?? await waitForUser(auth);
    return { app, auth, db, user };
  })();
  // 失敗したPromiseを残すと再試行ボタンが同じ失敗を返し続けるため、失敗時はキャッシュを捨てる
  initialized.catch(() => { initialized = undefined; });
  return initialized;
}
