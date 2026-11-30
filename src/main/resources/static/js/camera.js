class CameraManager {
  constructor(video, stage, canvas, callbacks = {}) {
    this.video = video;
    this.stage = stage;
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.callbacks = callbacks;
    this.stream = null;
    this.active = false;
    this.starting = null;
    this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
  }

  async start() {
    if (this.active) return;
    if (this.starting) return this.starting;
    this.starting = this.initialize();
    try {
      await this.starting;
    } finally {
      this.starting = null;
    }
  }

  async initialize() {
    this.callbacks.onStatus?.("loading", "Requesting camera");
    if (!window.isSecureContext) {
      throw this.cameraError("Secure connection required", "Open the game on localhost or HTTPS so the browser can access your webcam.");
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw this.cameraError("Camera not supported", "This browser does not support webcam access. Try the latest Chrome, Edge, Firefox, or Safari.");
    }

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 60 }
        }
      });
    } catch (error) {
      throw this.cameraError(...this.permissionMessage(error));
    }

    this.stream = stream;
    this.video.srcObject = stream;
    this.callbacks.onStatus?.("loading", "Camera connecting");

    try {
      await this.waitForVideo();
      await this.video.play();
      this.active = true;
      this.video.classList.add("ready");
      this.resizeCanvas();
      this.resizeObserver.observe(this.stage);
      stream.getVideoTracks().forEach(track => {
        track.addEventListener("ended", () => {
          if (this.active) {
            this.stop();
            this.callbacks.onError?.("Camera disconnected", "Your webcam stream ended. Reconnect it to keep playing.");
          }
        });
      });
      this.callbacks.onStatus?.("live", "Camera live");
      this.callbacks.onReady?.();
    } catch (error) {
      stream.getTracks().forEach(track => track.stop());
      this.stream = null;
      this.video.srcObject = null;
      throw this.cameraError("Camera could not start", error.message || "Check that another app is not using your webcam.");
    }
  }

  waitForVideo() {
    if (this.video.readyState >= HTMLMediaElement.HAVE_METADATA) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error("The camera took too long to respond."));
      }, 12000);
      const onReady = () => { cleanup(); resolve(); };
      const onError = () => { cleanup(); reject(new Error("The webcam video could not be loaded.")); };
      const cleanup = () => {
        clearTimeout(timeout);
        this.video.removeEventListener("loadedmetadata", onReady);
        this.video.removeEventListener("error", onError);
      };
      this.video.addEventListener("loadedmetadata", onReady);
      this.video.addEventListener("error", onError);
    });
  }

  permissionMessage(error) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return ["Camera permission denied", "Allow camera access in your browser’s site settings, then select Try again."];
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return ["No webcam found", "Connect a webcam to this device, then select Try again."];
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return ["Camera is busy", "Close other apps or browser tabs using the webcam, then try again."];
    }
    if (error.name === "OverconstrainedError") {
      return ["Camera settings unsupported", "Your webcam could not match the requested settings. Try a different camera or browser."];
    }
    return ["Camera unavailable", "Check your webcam connection and browser permissions, then try again."];
  }

  cameraError(title, message) {
    const error = new Error(message);
    error.title = title;
    this.callbacks.onStatus?.("error", "Camera offline");
    this.callbacks.onError?.(title, message);
    return error;
  }

  stop() {
    this.active = false;
    this.resizeObserver.disconnect();
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.video.pause();
    this.video.srcObject = null;
    this.video.classList.remove("ready");
    this.context?.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.callbacks.onStatus?.("off", "Camera off");
  }

  toggle() {
    if (this.active) {
      this.stop();
      return false;
    }
    return this.start().then(() => true);
  }

  resizeCanvas() {
    const rect = this.stage.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(rect.width * ratio));
    this.canvas.height = Math.max(1, Math.round(rect.height * ratio));
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.displayWidth = rect.width;
    this.displayHeight = rect.height;
  }

  mapPoint(point) {
    if (!this.video.videoWidth || !this.displayWidth) return { x: 0, y: 0 };
    const scale = Math.max(this.displayWidth / this.video.videoWidth, this.displayHeight / this.video.videoHeight);
    const renderedWidth = this.video.videoWidth * scale;
    const renderedHeight = this.video.videoHeight * scale;
    return {
      x: point.x * renderedWidth - (renderedWidth - this.displayWidth) / 2,
      y: point.y * renderedHeight - (renderedHeight - this.displayHeight) / 2
    };
  }

  drawLandmarks(hands, frame) {
    if (!this.context || !this.displayWidth) return;
    const ctx = this.context;
    ctx.clearRect(0, 0, this.displayWidth, this.displayHeight);
    const connections = [
      [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
      [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15],
      [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]
    ];

    hands.forEach(hand => {
      const points = hand.landmarks.map(point => this.mapPoint(point));
      ctx.save();
      ctx.lineWidth = 2;
      ctx.strokeStyle = hand.gestures?.pinching ? "#c4b5fd" : "#67e8f9";
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 7;
      ctx.globalAlpha = .8;
      connections.forEach(([start, end]) => {
        ctx.beginPath();
        ctx.moveTo(points[start].x, points[start].y);
        ctx.lineTo(points[end].x, points[end].y);
        ctx.stroke();
      });
      ctx.shadowBlur = 4;
      points.forEach((point, index) => {
        const isTip = [4, 8, 12, 16, 20].includes(index);
        ctx.beginPath();
        ctx.arc(point.x, point.y, isTip ? 4 : 2.6, 0, Math.PI * 2);
        ctx.fillStyle = isTip ? "#e0f2fe" : "#22d3ee";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(8, 11, 22, .8)";
        ctx.stroke();
      });
      ctx.restore();
    });

    if (frame) {
      const topLeft = this.mapPoint({ x: frame.x, y: frame.y });
      const bottomRight = this.mapPoint({ x: frame.x + frame.w, y: frame.y + frame.h });
      const x = Math.max(5, topLeft.x);
      const y = Math.max(5, topLeft.y);
      const width = Math.min(this.displayWidth - x - 5, bottomRight.x - x);
      const height = Math.min(this.displayHeight - y - 5, bottomRight.y - y);
      ctx.save();
      ctx.strokeStyle = frame.isStable ? "#34d399" : "#a78bfa";
      ctx.fillStyle = frame.isStable ? "rgba(52, 211, 153, .045)" : "rgba(139, 92, 246, .035)";
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 7]);
      ctx.fillRect(x, y, width, height);
      ctx.strokeRect(x, y, width, height);
      ctx.setLineDash([]);
      ctx.lineWidth = 4;
      const corner = Math.min(22, width / 5, height / 5);
      [[x, y, 1, 1], [x + width, y, -1, 1], [x, y + height, 1, -1], [x + width, y + height, -1, -1]].forEach(([cx, cy, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(cx + dx * corner, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * corner);
        ctx.stroke();
      });
      ctx.restore();
    }
  }

  capture(frame) {
    if (!this.active || this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      throw new Error("The webcam is not ready yet.");
    }
    if (!frame || frame.w < .12 || frame.h < .12) {
      throw new Error("Hold a larger frame steady before capturing.");
    }

    const videoWidth = this.video.videoWidth;
    const videoHeight = this.video.videoHeight;
    const x = Math.max(0, 1 - (frame.x + frame.w));
    const sourceX = Math.max(0, Math.floor(x * videoWidth));
    const sourceY = Math.max(0, Math.floor(frame.y * videoHeight));
    const sourceWidth = Math.min(videoWidth - sourceX, Math.max(1, Math.round(frame.w * videoWidth)));
    const sourceHeight = Math.min(videoHeight - sourceY, Math.max(1, Math.round(frame.h * videoHeight)));
    const scale = Math.min(1, 960 / sourceWidth, 960 / sourceHeight);
    const output = document.createElement("canvas");
    output.width = Math.max(64, Math.round(sourceWidth * scale));
    output.height = Math.max(64, Math.round(sourceHeight * scale));
    const context = output.getContext("2d");
    context.translate(output.width, 0);
    context.scale(-1, 1);
    context.drawImage(this.video, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, output.width, output.height);

    return {
      dataUrl: output.toDataURL("image/jpeg", .9),
      width: output.width,
      height: output.height,
      frame: { ...frame }
    };
  }
}

window.CameraManager = CameraManager;
