import { h } from "./dom.js";

export function showToast(message, type = "info", duration = 3500) {
  const region = document.querySelector("#toast-region");
  if (!region) return;
  const toast = h("div", { className: `toast toast-${type}`, role: "status" }, message);
  region.append(toast);
  requestAnimationFrame(() => toast.classList.add("visible"));
  setTimeout(() => {
    toast.classList.remove("visible");
    setTimeout(() => toast.remove(), 200);
  }, duration);
}
