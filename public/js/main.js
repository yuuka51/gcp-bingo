import { initializeFirebaseServices } from "./firebase.js";
import { clear, h } from "./ui/dom.js";

const root = document.querySelector("#app");
const connection = document.querySelector("#connection-status");
let stopView = () => { };
let services;

function route() {
  const match = location.hash.match(/^#\/(host|play)\/([^/?#]+)$/);
  if (!match) return { name: "home" };
  return { name: match[1], roomId: decodeURIComponent(match[2]) };
}

async function render() {
  stopView();
  stopView = () => { };
  clear(root).append(h("p", { className: "loading" }, "読み込み中..."));
  try {
    services ??= await initializeFirebaseServices();
    connection.textContent = "接続済み";
    const current = route();
    if (current.name === "host") {
      const { renderHost } = await import("./views/host.js");
      stopView = renderHost(root, { ...services, roomId: current.roomId });
    } else if (current.name === "play") {
      const { renderPlay } = await import("./views/play.js");
      stopView = renderPlay(root, { ...services, roomId: current.roomId });
    } else {
      const { renderHome } = await import("./views/home.js");
      stopView = renderHome(root, services);
    }
    root.focus();
  } catch (error) {
    connection.textContent = "未接続";
    clear(root).append(h("section", { className: "panel error-panel" }, h("h1", {}, "起動できません"), h("p", {}, error.message), h("button", { type: "button", onclick: () => { services = null; render(); } }, "再試行")));
  }
}

window.addEventListener("hashchange", render);
window.addEventListener("beforeunload", () => stopView());
render();
