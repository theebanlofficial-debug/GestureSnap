class PuzzleGame {
  constructor(canvas, image, gridSize, callbacks = {}) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.image = image;
    this.gridSize = gridSize;
    this.callbacks = callbacks;
    this.total = gridSize * gridSize;
    this.canvas.width = 900;
    this.canvas.height = Math.max(64, Math.round(900 * image.height / image.width));
    this.canvas.parentElement.style.maxWidth = `${Math.min(900, 570 * image.width / image.height)}px`;
    this.canvas.parentElement.style.marginInline = "auto";
    this.cellWidth = this.canvas.width / gridSize;
    this.cellHeight = this.canvas.height / gridSize;
    this.slots = [];
    this.dragged = null;
    this.hoverSlot = null;
    this.handCursor = null;
    this.pulses = [];
    this.moves = 0;
    this.startedAt = Date.now();
    this.completed = false;
    this.enabled = true;
    this.destroyed = false;
    this.bindEvents();
    this.shuffle();
    this.emitChange();
    this.animate();
  }

  bindEvents() {
    this.onPointerDown = event => this.pointerDown(event);
    this.onPointerMove = event => this.pointerMove(event);
    this.onPointerUp = event => this.pointerUp(event);
    this.onPointerCancel = () => this.cancelDrag();
    this.onPointerLeave = () => { if (!this.dragged) this.hoverSlot = null; };
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointercancel", this.onPointerCancel);
    this.canvas.addEventListener("pointerleave", this.onPointerLeave);
  }

  shuffle() {
    let best = null;
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const pieces = Array.from({ length: this.total }, (_, index) => index);
      for (let index = pieces.length - 1; index > 0; index -= 1) {
        const random = Math.floor(Math.random() * (index + 1));
        [pieces[index], pieces[random]] = [pieces[random], pieces[index]];
      }
      const correct = pieces.reduce((count, piece, slot) => count + (piece === slot ? 1 : 0), 0);
      if (!best || correct < best.correct) best = { pieces, correct };
      if (correct <= (this.total === 4 ? 0 : 1)) break;
    }
    this.slots = best.pieces;
    this.moves = 0;
    this.startedAt = Date.now();
    this.completed = false;
    this.enabled = true;
    this.dragged = null;
    this.pulses = [];
    this.canvas.classList.remove("grabbing");
  }

  restart() {
    this.shuffle();
    this.emitChange();
    this.callbacks.onFeedback?.("restart", "Pieces reshuffled");
  }

  pointerPosition(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * this.canvas.width / rect.width,
      y: (event.clientY - rect.top) * this.canvas.height / rect.height
    };
  }

  pointerDown(event) {
    if (!this.enabled || this.completed || event.button > 0) return;
    const point = this.pointerPosition(event);
    this.handCursor = { ...point, visible: true, pinching: false };
    if (this.grabAt(point.x, point.y, false)) {
      this.canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
    }
  }

  pointerMove(event) {
    const point = this.pointerPosition(event);
    this.handCursor = { ...point, visible: true, pinching: Boolean(this.dragged) };
    if (this.dragged) {
      this.dragged.x = point.x - this.dragged.offsetX;
      this.dragged.y = point.y - this.dragged.offsetY;
      this.hoverSlot = this.slotAt(point.x, point.y);
      event.preventDefault();
    } else {
      this.hoverSlot = this.slotAt(point.x, point.y);
    }
  }

  pointerUp(event) {
    if (!this.dragged) return;
    const point = this.pointerPosition(event);
    this.dropAt(point.x, point.y);
    if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId);
  }

  slotAt(x, y) {
    if (x < 0 || y < 0 || x >= this.canvas.width || y >= this.canvas.height) return null;
    const column = Math.floor(x / this.cellWidth);
    const row = Math.floor(y / this.cellHeight);
    return row * this.gridSize + column;
  }

  pieceAt(x, y) {
    const slot = this.slotAt(x, y);
    if (slot === null || this.slots[slot] === null || this.isCorrect(slot)) return null;
    return { piece: this.slots[slot], slot };
  }

  grabAt(x, y, centerOnPointer = true) {
    if (!this.enabled || this.completed || this.dragged) return false;
    const target = this.pieceAt(x, y);
    if (!target) return false;
    this.dragged = {
      piece: target.piece,
      originSlot: target.slot,
      x: centerOnPointer ? x - this.cellWidth / 2 : x - (x % this.cellWidth),
      y: centerOnPointer ? y - this.cellHeight / 2 : y - (y % this.cellHeight),
      offsetX: centerOnPointer ? this.cellWidth / 2 : x % this.cellWidth,
      offsetY: centerOnPointer ? this.cellHeight / 2 : y % this.cellHeight
    };
    this.slots[target.slot] = null;
    this.hoverSlot = this.slotAt(x, y);
    this.canvas.classList.add("grabbing");
    this.callbacks.onFeedback?.("grab", "Piece selected");
    return true;
  }

  moveHand(x, y, pinching) {
    this.handCursor = { x, y, visible: true, pinching };
    this.hoverSlot = this.slotAt(x, y);
    if (this.dragged) {
      this.dragged.x = x - this.dragged.offsetX;
      this.dragged.y = y - this.dragged.offsetY;
    }
  }

  hideHandCursor() {
    if (this.handCursor) this.handCursor.visible = false;
  }

  dropAt(x, y) {
    if (!this.dragged) return false;
    const dragged = this.dragged;
    const targetSlot = this.slotAt(x, y);
    this.dragged = null;
    this.canvas.classList.remove("grabbing");
    if (targetSlot === null || targetSlot === dragged.originSlot || this.isCorrect(targetSlot)) {
      this.slots[dragged.originSlot] = dragged.piece;
      this.callbacks.onFeedback?.("return", "Piece returned");
      this.emitChange();
      return false;
    }

    const occupant = this.slots[targetSlot];
    this.slots[targetSlot] = dragged.piece;
    this.slots[dragged.originSlot] = occupant;
    this.moves += 1;

    if (dragged.piece === targetSlot) {
      this.pulses.push({ slot: targetSlot, startedAt: performance.now(), correct: true });
      this.callbacks.onFeedback?.("correct", "Perfect fit!");
    } else {
      this.pulses.push({ slot: targetSlot, startedAt: performance.now(), correct: false });
      this.canvas.parentElement.classList.remove("is-wrong");
      void this.canvas.parentElement.offsetWidth;
      this.canvas.parentElement.classList.add("is-wrong");
      setTimeout(() => this.canvas.parentElement?.classList.remove("is-wrong"), 360);
      this.callbacks.onFeedback?.("wrong", "Not quite — keep going!");
    }

    this.emitChange();
    if (this.getCorrectCount() === this.total && !this.completed) {
      this.completed = true;
      this.enabled = false;
      setTimeout(() => this.callbacks.onComplete?.(this.getSummary()), 500);
    }
    return true;
  }

  cancelDrag() {
    if (!this.dragged) return;
    this.slots[this.dragged.originSlot] = this.dragged.piece;
    this.dragged = null;
    this.canvas.classList.remove("grabbing");
    this.emitChange();
  }

  isCorrect(slot) {
    return this.slots[slot] !== null && this.slots[slot] === slot;
  }

  getCorrectCount() {
    return this.slots.reduce((count, piece, slot) => count + (piece === slot ? 1 : 0), 0);
  }

  getElapsedSeconds() {
    return Math.max(0, Math.floor((Date.now() - this.startedAt) / 1000));
  }

  getScore() {
    const bonuses = { 2: 0, 3: 250, 4: 500 };
    return Math.max(100, this.total * 500 + bonuses[this.gridSize] - this.getElapsedSeconds() * 4 - this.moves * 15);
  }

  getSummary() {
    return {
      elapsedSeconds: this.getElapsedSeconds(),
      moves: this.moves,
      finalScore: this.getScore(),
      difficulty: this.gridSize === 2 ? "easy" : this.gridSize === 3 ? "medium" : "hard"
    };
  }

  emitChange() {
    const correct = this.getCorrectCount();
    this.callbacks.onChange?.({
      correct,
      remaining: this.total - correct,
      moves: this.moves,
      total: this.total,
      progress: Math.round(correct / this.total * 100)
    });
  }

  roundedRect(x, y, width, height, radius) {
    this.context.beginPath();
    this.context.roundRect(x, y, width, height, radius);
  }

  drawPiece(piece, x, y, selected = false, correct = false, pulse = null) {
    const ctx = this.context;
    const gap = Math.max(2, this.cellWidth * .012);
    const width = this.cellWidth - gap;
    const height = this.cellHeight - gap;
    let scale = 1;
    if (pulse) {
      const progress = Math.min(1, (performance.now() - pulse.startedAt) / 450);
      scale = 1 + Math.sin(progress * Math.PI) * .035;
    }
    const drawX = x + gap / 2 - (width * (scale - 1)) / 2;
    const drawY = y + gap / 2 - (height * (scale - 1)) / 2;
    const drawWidth = width * scale;
    const drawHeight = height * scale;
    const sourceColumn = piece % this.gridSize;
    const sourceRow = Math.floor(piece / this.gridSize);
    const sourceWidth = this.image.width / this.gridSize;
    const sourceHeight = this.image.height / this.gridSize;

    ctx.save();
    if (selected) {
      ctx.shadowColor = "#a78bfa";
      ctx.shadowBlur = 24;
    } else if (correct) {
      ctx.shadowColor = "rgba(52, 211, 153, .45)";
      ctx.shadowBlur = 10;
    } else {
      ctx.shadowColor = "rgba(0, 0, 0, .4)";
      ctx.shadowBlur = 8;
    }
    this.roundedRect(drawX, drawY, drawWidth, drawHeight, Math.max(4, this.cellWidth * .035));
    ctx.clip();
    ctx.drawImage(this.image, sourceColumn * sourceWidth, sourceRow * sourceHeight, sourceWidth, sourceHeight,
      drawX, drawY, drawWidth, drawHeight);
    if (selected) {
      ctx.fillStyle = "rgba(139, 92, 246, .13)";
      ctx.fillRect(drawX, drawY, drawWidth, drawHeight);
    }
    ctx.restore();

    ctx.save();
    this.roundedRect(drawX, drawY, drawWidth, drawHeight, Math.max(4, this.cellWidth * .035));
    ctx.lineWidth = selected ? 4 : correct ? 2.5 : 1;
    ctx.strokeStyle = selected ? "#c4b5fd" : correct ? "rgba(52, 211, 153, .85)" : "rgba(255, 255, 255, .13)";
    ctx.stroke();
    ctx.restore();
  }

  draw() {
    const ctx = this.context;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const background = ctx.createLinearGradient(0, 0, this.canvas.width, this.canvas.height);
    background.addColorStop(0, "#111b30");
    background.addColorStop(1, "#080d19");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    for (let slot = 0; slot < this.total; slot += 1) {
      const x = (slot % this.gridSize) * this.cellWidth;
      const y = Math.floor(slot / this.gridSize) * this.cellHeight;
      this.roundedRect(x + 3, y + 3, this.cellWidth - 6, this.cellHeight - 6, 8);
      ctx.fillStyle = "rgba(148, 163, 184, .035)";
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, .07)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    if (this.hoverSlot !== null && !this.isCorrect(this.hoverSlot)) {
      const x = (this.hoverSlot % this.gridSize) * this.cellWidth;
      const y = Math.floor(this.hoverSlot / this.gridSize) * this.cellHeight;
      this.roundedRect(x + 4, y + 4, this.cellWidth - 8, this.cellHeight - 8, 9);
      ctx.fillStyle = this.dragged ? "rgba(139, 92, 246, .12)" : "rgba(96, 165, 250, .06)";
      ctx.fill();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = this.dragged ? "rgba(196, 181, 253, .6)" : "rgba(96, 165, 250, .25)";
      ctx.stroke();
      ctx.setLineDash([]);
    }

    this.slots.forEach((piece, slot) => {
      if (piece === null) return;
      const pulse = this.pulses.find(item => item.slot === slot && performance.now() - item.startedAt < 450);
      this.drawPiece(piece, (slot % this.gridSize) * this.cellWidth, Math.floor(slot / this.gridSize) * this.cellHeight,
        false, this.isCorrect(slot), pulse);
    });

    if (this.dragged) this.drawPiece(this.dragged.piece, this.dragged.x, this.dragged.y, true, false);

    if (this.handCursor?.visible) {
      const { x, y, pinching } = this.handCursor;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, pinching ? 19 : 25, 0, Math.PI * 2);
      ctx.fillStyle = pinching ? "rgba(139, 92, 246, .15)" : "rgba(34, 211, 238, .08)";
      ctx.fill();
      ctx.strokeStyle = pinching ? "#c4b5fd" : "#67e8f9";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 8, y); ctx.lineTo(x + 8, y);
      ctx.moveTo(x, y - 8); ctx.lineTo(x, y + 8);
      ctx.stroke();
      ctx.restore();
    }
  }

  animate = () => {
    if (this.destroyed) return;
    this.draw();
    this.pulses = this.pulses.filter(pulse => performance.now() - pulse.startedAt < 450);
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.animationFrame);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerCancel);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
  }
}

window.PuzzleGame = PuzzleGame;
