import qrcode from "https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/+esm";
import { h } from "./dom.js";

export function qrView(url, { size = 320 } = {}) {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const wrapper = h("div", { className: "qr-view" });
  const image = h("img", { src: qr.createDataURL(8, 16), alt: "参加用QRコード", width: size, height: size });
  const text = h("p", { className: "break-all" }, url);
  const fullscreen = h("button", { type: "button", className: "secondary", onclick: () => wrapper.requestFullscreen?.() }, "QRを全画面表示");
  wrapper.append(image, text, fullscreen);
  return wrapper;
}
