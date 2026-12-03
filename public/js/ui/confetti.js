export function launchConfetti() {
  const colors = ["#4285f4", "#ea4335", "#fbbc04", "#34a853"];
  const container = document.createElement("div");
  container.className = "confetti";
  for (let index = 0; index < 60; index += 1) {
    const piece = document.createElement("i");
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[index % colors.length];
    piece.style.animationDelay = `${Math.random() * 0.5}s`;
    piece.style.animationDuration = `${1.8 + Math.random()}s`;
    container.append(piece);
  }
  document.body.append(container);
  setTimeout(() => container.remove(), 3500);
}
