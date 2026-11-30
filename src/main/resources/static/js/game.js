class ARPuzzleGame {
  constructor() {
    this.element = selector => document.querySelector(selector);
    this.video = this.element("#webcam");
    this.stage = this.element("#camera-stage");
    this.trackingCanvas = this.element("#tracking-canvas");
    this.puzzleCanvas = this.element("#puzzle-canvas");
    this.difficulty = new URLSearchParams(location.search).get("difficulty") || "easy";
    if (!["easy", "medium", "hard"].includes(this.difficulty)) this.difficulty = "easy";
    this.difficultySizes = { easy: 2, medium: 3, hard: 4 };
    this.difficultyDescriptions = { easy: "A relaxed warm-up", medium: "A satisfying challenge", hard: "For the puzzle masters" };
    this.phase = "frame";
    this.captured = null;
    this.session = null;
    this.puzzle = null;
    this.timerInterval = null;
    this.startedAt = Date.now();
    this.lastCaptureAt = 0;
    this.lastCursor = null;
    this.finishing = false;
    this.cameraBusy = false;
    this.detector = new GestureDetector();
    this.camera = new CameraManager(this.video, this.stage, this.trackingCanvas, {
      onStatus: (state, label) => this.onCameraStatus(state, label),
      onError: (title, message) => this.showCameraError(title, message)
    });
    this.tracker = new HandTrackingEngine(this.video, this.camera, this.detector, {
      onStatus: (state, label) => this.onTrackingStatus(state, label),
      onError: (title, message) => this.onTrackingError(title, message),
      onUpdate: gestures => this.onGestures(gestures)
    });
    this.bindEvents();
    this.setDifficulty(this.difficulty);
    window.arPuzzleGame = this;
    window.addEventListener("beforeunload", () => this.destroy(), { once: true });
  }

  async init() {
    try {
      await this.camera.start();
      await this.tracker.start();
    } catch (error) {
      console.warn("Game initialization:", error);
    }
  }

  bindEvents() {
    document.querySelectorAll(".difficulty-option").forEach(button => {
      button.addEventListener("click", () => this.setDifficulty(button.dataset.difficulty));
    });
    this.element("#continue-btn").addEventListener("click", () => this.continueToPuzzle());
    this.element("#recapture-btn").addEventListener("click", () => this.recapture());
    this.element("#retry-camera").addEventListener("click", () => this.toggleCamera(true));
    [this.element("#camera-toggle"), this.element("#camera-toggle-secondary")].forEach(button => {
      button.addEventListener("click", () => this.toggleCamera());
    });
    this.element("#restart-btn").addEventListener("click", () => this.restartPuzzle());
    this.element("#preview-toggle").addEventListener("click", () => {
      const preview = this.element("#original-preview");
      preview.hidden = !preview.hidden;
      this.element("#preview-toggle").setAttribute("aria-label", preview.hidden ? "Show original image" : "Hide original image");
    });
  }

  setDifficulty(difficulty) {
    this.difficulty = difficulty;
    document.querySelectorAll(".difficulty-option").forEach(button => {
      const active = button.dataset.difficulty === difficulty;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    this.element("#difficulty-description").textContent = this.difficultyDescriptions[difficulty];
    if (this.session && this.session.difficulty !== difficulty) this.session = null;
    if (this.captured) {
      this.element("#continue-btn").innerHTML = `Build my ${difficulty} puzzle <svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>`;
    }
  }

  onCameraStatus(state, label) {
    const badge = this.element("#camera-status-badge");
    badge.className = `status-badge ${state === "live" ? "" : state}`;
    badge.querySelector("span").textContent = label;
    document.body.classList.toggle("camera-is-off", state !== "live");
    if (state === "live") {
      this.element("#camera-placeholder").hidden = true;
      this.element("#camera-error").hidden = true;
      this.element("#tracking-header-status").textContent = "Camera live · tracking hands";
    } else if (state === "off") {
      this.element("#tracking-header-status").textContent = "Camera off";
    }
    const off = !this.camera.active;
    [this.element("#camera-toggle"), this.element("#camera-toggle-secondary")].forEach(button => {
      button.setAttribute("aria-label", off ? "Turn camera on" : "Turn camera off");
      button.title = off ? "Turn camera on" : "Turn camera off";
    });
  }

  showCameraError(title, message) {
    this.element("#camera-placeholder").hidden = true;
    this.element("#camera-error").hidden = false;
    this.element("#camera-error-title").textContent = title;
    this.element("#camera-error-message").textContent = message;
    this.element("#tracking-header-status").textContent = "Camera unavailable";
    this.element("#tracking-badge").querySelector("span").textContent = "Camera unavailable";
    this.tracker.stop();
  }

  onTrackingStatus(state, label) {
    const badge = this.element("#tracking-badge");
    if (state === "live") {
      badge.querySelector("span").textContent = "Hands tracked";
      this.element("#tracking-header-status").textContent = "Camera live · tracking hands";
    } else if (state === "loading") {
      badge.querySelector("span").textContent = label;
      this.element("#tracking-header-status").textContent = "Loading hand tracking";
    } else if (state === "off" && this.camera.active) {
      badge.querySelector("span").textContent = "Tracking paused";
    }
  }

  onTrackingError(title, message) {
    this.element("#tracking-badge").querySelector("span").textContent = "Tracking unavailable";
    this.element("#tracking-header-status").textContent = "Tracking unavailable";
    this.element("#camera-tip-text").textContent = message;
    this.showToast(`${title}. ${message}`, "error", 6500);
  }

  onGestures(gestures) {
    const now = performance.now();
    const handCount = gestures.hands.length;
    this.element("#tracking-badge").querySelector("span").textContent = handCount ? `${handCount} hand${handCount === 1 ? "" : "s"} tracked` : "Looking for hands";

    if (this.phase === "frame" || this.phase === "capturing") {
      const frame = gestures.frame;
      const detected = Boolean(frame?.isStable);
      this.element("#frame-readout").classList.toggle("detected", detected);
      this.element("#frame-meter-fill").style.width = detected ? "100%" : frame ? "68%" : handCount === 2 ? "28%" : "0%";
      this.element("#frame-readout-text").textContent = this.phase === "capturing" ? "CAPTURING YOUR SCENE…"
        : detected ? "FRAME DETECTED — PINCH TO CAPTURE"
          : frame ? "HOLD THE FRAME STEADY"
            : handCount === 2 ? "Separate thumbs and index fingers" : "Show both hands";
      this.element("#gesture-status").textContent = this.phase === "capturing" ? "Capturing image"
        : detected ? "FRAME DETECTED"
          : handCount === 2 ? "BUILDING FRAME"
            : gestures.hands.some(hand => hand.gestures.open) ? "OPEN HAND"
              : handCount ? "HAND DETECTED" : "Waiting for hands";

      if (this.phase === "frame" && gestures.anyPinchStarted && frame && now - frame.updatedAt < 1500 && now - this.lastCaptureAt > 2200) {
        this.lastCaptureAt = now;
        this.captureScene(frame);
      }
      return;
    }

    if (this.phase !== "solving" || !this.puzzle) return;
    if (gestures.point) {
      const x = Math.max(0, Math.min(1, gestures.point.x)) * this.puzzleCanvas.width;
      const y = Math.max(0, Math.min(1, gestures.point.y)) * this.puzzleCanvas.height;
      this.lastCursor = { x, y };
      this.puzzle.moveHand(x, y, gestures.pinching);
      if (gestures.pinchStarted) this.puzzle.grabAt(x, y, true);
      if (gestures.pinchEnded) this.puzzle.dropAt(x, y);
      this.element("#gesture-status").textContent = gestures.pinching ? "GRABBING PIECE" : "POINTING";
    } else {
      this.puzzle.hideHandCursor();
      if (gestures.pinchEnded && this.lastCursor) this.puzzle.dropAt(this.lastCursor.x, this.lastCursor.y);
      this.element("#gesture-status").textContent = handCount ? "SHOW INDEX FINGER" : "Waiting for hands";
    }
    this.element("#frame-readout").classList.remove("detected");
    this.element("#frame-meter-fill").style.width = gestures.point ? "100%" : "0%";
    this.element("#frame-readout-text").textContent = gestures.pinching ? "PINCH HELD — MOVE TO POSITION" : "POINT TO CONTROL THE PUZZLE";
  }

  async captureScene(frame) {
    if (this.phase !== "frame") return;
    this.phase = "capturing";
    const flash = this.element("#capture-flash");
    flash.classList.remove("fire");
    void flash.offsetWidth;
    flash.classList.add("fire");
    try {
      this.captured = this.camera.capture(frame);
      this.element("#captured-preview").src = this.captured.dataUrl;
      this.element("#capture-instructions").hidden = true;
      this.element("#capture-success").hidden = false;
      this.element("#continue-btn").disabled = false;
      this.element("#continue-btn").textContent = `Build my ${this.difficulty} puzzle →`;
      this.element("#recapture-btn").hidden = false;
      this.element("#camera-tip-text").textContent = "Great capture! Choose a difficulty, then continue to your shuffled puzzle.";
      this.phase = "captured";
      this.showToast("Image captured successfully!", "success");
    } catch (error) {
      console.warn("Capture failed:", error);
      this.phase = "frame";
      this.showToast(error.message || "Could not capture the frame. Please try again.", "error");
    }
  }

  recapture() {
    this.phase = "frame";
    this.captured = null;
    this.session = null;
    this.element("#captured-preview").removeAttribute("src");
    this.element("#capture-success").hidden = true;
    this.element("#capture-instructions").hidden = false;
    this.element("#continue-btn").disabled = true;
    this.element("#continue-btn").textContent = "Capture an image to continue →";
    this.element("#recapture-btn").hidden = true;
    this.element("#camera-tip-text").textContent = "Build a new frame, hold it steady, then pinch to capture again.";
    this.showToast("Ready for a new capture", "success");
  }

  async continueToPuzzle() {
    if (!this.captured || this.phase !== "captured") return;
    const button = this.element("#continue-btn");
    this.phase = "preparing";
    button.disabled = true;
    button.textContent = "Creating your puzzle…";
    try {
      if (!this.session || this.session.difficulty !== this.difficulty) {
        this.session = await this.api("/api/game/sessions", {
          method: "POST",
          body: JSON.stringify({ difficulty: this.difficulty })
        });
      }
      await this.api(`/api/game/sessions/${encodeURIComponent(this.session.sessionId)}/capture`, {
        method: "PUT",
        body: JSON.stringify({ dataUrl: this.captured.dataUrl })
      });
      await this.buildPuzzle();
    } catch (error) {
      console.warn("Could not prepare puzzle:", error);
      this.phase = "captured";
      button.disabled = false;
      button.textContent = "Try again";
      this.showToast(error.message || "The server could not prepare your puzzle.", "error", 6000);
    }
  }

  buildPuzzle() {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        this.element("#capture-panel").hidden = true;
        this.element("#puzzle-panel").hidden = false;
        this.element("#original-preview-image").src = this.captured.dataUrl;
        this.element("#board-loading").hidden = false;
        this.element("#active-difficulty").textContent = this.difficulty.toUpperCase();
        this.element("#piece-total-label").textContent = `${this.difficultySizes[this.difficulty] ** 2} pieces`;
        this.element("#camera-tip-text").textContent = "Move your index finger to control the purple cursor. Pinch to grab; release to drop.";
        this.phase = "solving";
        this.startedAt = Date.now();
        this.updateTimer();
        clearInterval(this.timerInterval);
        this.timerInterval = setInterval(() => this.updateTimer(), 250);
        this.puzzle = new PuzzleGame(this.puzzleCanvas, image, this.difficultySizes[this.difficulty], {
          onChange: state => this.updateDashboard(state),
          onComplete: summary => this.finishGame(summary),
          onFeedback: (type, message) => {
            if (type === "correct") this.showToast("Perfect fit! Piece locked in place.", "success");
            if (type === "wrong") this.showToast("Not quite — that piece can still move.", "error", 2200);
            if (type === "restart") this.showToast("Pieces reshuffled. Timer reset.", "success");
          }
        });
        this.element("#board-loading").hidden = true;
        resolve();
      };
      image.onerror = () => reject(new Error("The captured image could not be loaded."));
      image.src = this.captured.dataUrl;
    });
  }

  updateDashboard(state) {
    this.element("#moves").textContent = state.moves;
    this.element("#correct-count").textContent = state.correct;
    this.element("#total-count").textContent = ` / ${state.total}`;
    this.element("#remaining-count").textContent = state.remaining;
    this.element("#progress-percent").textContent = `${state.progress}%`;
    this.element("#progress-bar").style.width = `${state.progress}%`;
  }

  updateTimer() {
    const seconds = Math.max(0, Math.floor((Date.now() - this.startedAt) / 1000));
    this.element("#timer").textContent = this.formatTime(seconds);
  }

  formatTime(seconds) {
    const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
    const remainder = (seconds % 60).toString().padStart(2, "0");
    return `${minutes}:${remainder}`;
  }

  restartPuzzle() {
    if (!this.puzzle || this.phase !== "solving") return;
    this.finishing = false;
    this.puzzle.restart();
    this.startedAt = Date.now();
    this.updateTimer();
    this.element("#original-preview").hidden = true;
  }

  async finishGame(summary) {
    if (this.finishing) return;
    this.finishing = true;
    clearInterval(this.timerInterval);
    this.updateTimer();
    this.puzzle.enabled = false;
    this.element("#saving-overlay").hidden = false;
    let saved = false;
    let serverResult = null;
    try {
      serverResult = await this.api(`/api/game/sessions/${encodeURIComponent(this.session.sessionId)}/results`, {
        method: "POST",
        body: JSON.stringify(summary)
      });
      saved = true;
    } catch (error) {
      console.warn("Result could not be saved:", error);
    }
    const result = {
      ...summary,
      ...(serverResult || {}),
      sessionId: this.session.sessionId,
      capturedImage: this.captured.dataUrl,
      saved
    };
    try { sessionStorage.setItem("arPuzzleResult", JSON.stringify(result)); } catch (error) { console.warn("Session storage:", error); }
    setTimeout(() => { location.href = "/completion"; }, saved ? 650 : 1200);
  }

  async toggleCamera(forceStart = false) {
    if (this.cameraBusy) return;
    this.cameraBusy = true;
    const buttons = [this.element("#camera-toggle"), this.element("#camera-toggle-secondary"), this.element("#retry-camera")];
    buttons.forEach(button => { button.disabled = true; });
    try {
      if (this.camera.active && !forceStart) {
        this.camera.stop();
        this.tracker.stop();
        this.showToast(this.phase === "solving" ? "Camera off — mouse controls are still available." : "Camera off. Turn it on to capture a scene.");
      } else {
        await this.camera.start();
        await this.tracker.start();
        this.showToast("Camera and hand tracking reconnected", "success");
      }
    } catch (error) {
      console.warn("Camera toggle:", error);
    } finally {
      this.cameraBusy = false;
      buttons.forEach(button => { button.disabled = false; });
    }
  }

  async api(path, options = {}) {
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    const response = await fetch(path, { ...options, headers });
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try {
        const body = await response.json();
        message = body.message || body.error || message;
      } catch (error) {
        try { message = await response.clone().text(); } catch (ignored) { message = `Request failed (${response.status})`; }
      }
      throw new Error(message);
    }
    if (response.status === 204) return null;
    return response.json();
  }

  showToast(message, type = "info", duration = 3200) {
    const toast = this.element("#game-toast");
    this.element("#toast-message").textContent = message;
    toast.className = `game-toast visible ${type}`;
    clearTimeout(this.toastTimeout);
    this.toastTimeout = setTimeout(() => toast.classList.remove("visible"), duration);
  }

  destroy() {
    clearInterval(this.timerInterval);
    clearTimeout(this.toastTimeout);
    this.puzzle?.destroy();
    this.tracker.stop();
    this.camera.stop();
  }
}

window.ARPuzzleGame = ARPuzzleGame;
