class HandTrackingEngine {
  constructor(video, camera, detector, callbacks = {}) {
    this.video = video;
    this.camera = camera;
    this.detector = detector;
    this.callbacks = callbacks;
    this.hands = null;
    this.running = false;
    this.busy = false;
    this.animationFrame = null;
    this.lastSentAt = 0;
    this.errorReported = false;
  }

  async start() {
    if (this.running) return;
    this.errorReported = false;
    this.callbacks.onStatus?.("loading", "Loading hand tracking");
    if (!window.Hands) {
      throw new Error("MediaPipe could not load. Check your internet connection and reload the page.");
    }

    this.hands = new window.Hands({
      locateFile: file => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/${file}`
    });
    this.hands.setOptions({
      maxNumHands: 2,
      modelComplexity: 0,
      minDetectionConfidence: .6,
      minTrackingConfidence: .55,
      selfieMode: false
    });
    this.hands.onResults(results => this.onResults(results));
    this.running = true;
    this.callbacks.onStatus?.("loading", "Warming up hand tracking");

    if (this.video.readyState < HTMLMediaElement.HAVE_METADATA) {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => { cleanup(); reject(new Error("Waiting for the webcam timed out.")); }, 15000);
        const ready = () => { cleanup(); resolve(); };
        const cleanup = () => {
          clearTimeout(timeout);
          this.video.removeEventListener("loadedmetadata", ready);
        };
        this.video.addEventListener("loadedmetadata", ready);
      });
    }
    this.callbacks.onStatus?.("live", "Hand tracking live");
    this.loop();
  }

  loop = async () => {
    if (!this.running) return;
    const now = performance.now();
    if (this.camera.active && !this.busy && this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && now - this.lastSentAt >= 30) {
      this.busy = true;
      this.lastSentAt = now;
      try {
        await this.hands.send({ image: this.video });
      } catch (error) {
        if (!this.errorReported) {
          this.errorReported = true;
          console.warn("MediaPipe tracking error:", error);
          this.callbacks.onError?.("Hand tracking interrupted", "The tracking model stopped responding. Restart the camera to reconnect.");
        }
      } finally {
        this.busy = false;
      }
    }
    if (this.running) this.animationFrame = requestAnimationFrame(this.loop);
  };

  onResults(results) {
    if (!this.running) return;
    const handedness = results.multiHandedness || [];
    const rawHands = (results.multiHandLandmarks || []).map((landmarks, index) => ({
      id: handedness[index]?.label?.toLowerCase() || `hand-${index}`,
      handedness: handedness[index]?.label || "Hand",
      score: handedness[index]?.score || 0,
      landmarks: landmarks.map(point => ({ x: 1 - point.x, y: point.y, z: point.z }))
    }));
    const gestures = this.detector.process(rawHands);
    this.detector.rememberPinch(gestures.pinching);
    this.camera.drawLandmarks(gestures.hands, gestures.frame);
    this.callbacks.onUpdate?.(gestures);
  }

  stop() {
    this.running = false;
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
    this.detector.reset();
    try { this.hands?.close(); } catch (error) { console.debug("MediaPipe cleanup:", error); }
    this.hands = null;
    this.callbacks.onStatus?.("off", "Tracking paused");
  }
}

window.HandTrackingEngine = HandTrackingEngine;
