document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".current-year").forEach(element => {
    element.textContent = new Date().getFullYear();
  });

  const page = document.body.dataset.page;
  if (page === "game") {
    const game = new ARPuzzleGame();
    game.init();
  }
  if (page === "completion") initializeCompletion();
});

function initializeCompletion() {
  const confetti = document.querySelector("#confetti");
  const colors = ["#60a5fa", "#a78bfa", "#22d3ee", "#f0abfc", "#fcd34d", "#34d399"];
  for (let index = 0; index < 65; index += 1) {
    const piece = document.createElement("i");
    piece.style.setProperty("--x", `${Math.random() * 100}%`);
    piece.style.setProperty("--w", `${5 + Math.random() * 7}px`);
    piece.style.setProperty("--c", colors[index % colors.length]);
    piece.style.setProperty("--d", `${3.5 + Math.random() * 3}s`);
    piece.style.setProperty("--delay", `${Math.random() * 1.2}s`);
    piece.style.setProperty("--r", `${180 + Math.random() * 720}deg`);
    confetti.appendChild(piece);
  }
  setTimeout(() => confetti.replaceChildren(), 7500);

  let result;
  try { result = JSON.parse(sessionStorage.getItem("arPuzzleResult") || "null"); } catch (error) { result = null; }
  if (!result) {
    document.querySelector("#completion-content").hidden = true;
    document.querySelector("#empty-result").hidden = false;
    document.querySelector(".completion-card h1").textContent = "READY TO PLAY?";
    document.querySelector(".completion-subtitle").textContent = "Your completed puzzle will appear here.";
    confetti.replaceChildren();
    return;
  }

  const seconds = Number(result.elapsedSeconds) || 0;
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");
  document.querySelector("#final-score").textContent = Number(result.finalScore || 0).toLocaleString();
  document.querySelector("#result-time").textContent = `${minutes}:${remainder}`;
  document.querySelector("#result-difficulty").textContent = result.difficulty || "easy";
  document.querySelector("#result-moves").textContent = Number(result.moves || 0);
  document.querySelector("#score-caption").textContent = result.finalScore >= 5000 ? "Outstanding performance" : result.finalScore >= 3000 ? "A brilliant solve" : "Points earned";
  const saved = document.querySelector("#score-saved");
  saved.querySelector("span").textContent = result.saved ? "Result saved for this session" : "Score calculated locally — server was unavailable";

  const image = document.querySelector("#completed-image");
  const fallback = result.sessionId ? `/api/game/sessions/${encodeURIComponent(result.sessionId)}/capture` : "";
  image.onerror = () => {
    if (fallback && image.src !== new URL(fallback, location.href).href) image.src = fallback;
  };
  image.src = result.capturedImage || fallback;
  if (!result.capturedImage && !fallback) image.style.display = "none";
}
