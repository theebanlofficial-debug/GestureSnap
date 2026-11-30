class GestureDetector {
  constructor() {
    this.handStates = new Map();
    this.frameState = null;
    this.stableSince = 0;
    this.lastFrameAt = 0;
  }

  distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  distanceFromWrist(landmarks, tip, joint) {
    return this.distance(landmarks[tip], landmarks[0]) > this.distance(landmarks[joint], landmarks[0]) * 1.08;
  }

  detectHand(hand, now) {
    const landmarks = hand.landmarks;
    const previous = this.handStates.get(hand.id) || {};
    const pinchDistance = Math.hypot((landmarks[4].x - landmarks[8].x) * 1.35, landmarks[4].y - landmarks[8].y);
    const pinching = previous.pinching ? pinchDistance < .078 : pinchDistance < .055;
    const rawPoint = { x: landmarks[8].x, y: landmarks[8].y };
    const point = previous.point ? {
      x: previous.point.x * .55 + rawPoint.x * .45,
      y: previous.point.y * .55 + rawPoint.y * .45
    } : rawPoint;
    const extended = [
      this.distanceFromWrist(landmarks, 8, 6),
      this.distanceFromWrist(landmarks, 12, 10),
      this.distanceFromWrist(landmarks, 16, 14),
      this.distanceFromWrist(landmarks, 20, 18)
    ];
    const thumbExtended = this.distance(landmarks[4], landmarks[0]) > this.distance(landmarks[3], landmarks[0]) * 1.02;
    const gestures = {
      pinchDistance,
      pinching,
      pinchStarted: pinching && !previous.pinching,
      pinchEnded: !pinching && previous.pinching,
      open: extended.every(Boolean) && thumbExtended,
      pointing: extended[0] && !extended[1] && !extended[2] && !extended[3],
      indexExtended: extended[0],
      thumbExtended
    };
    const state = { gestures, point, lastSeen: now };
    this.handStates.set(hand.id, state);
    return { ...hand, gestures, point };
  }

  detectFrame(hands, now) {
    let candidate = null;
    if (hands.length === 2) {
      const sorted = [...hands].sort((a, b) => {
        const aCenter = (a.landmarks[4].x + a.landmarks[8].x) / 2;
        const bCenter = (b.landmarks[4].x + b.landmarks[8].x) / 2;
        return aCenter - bCenter;
      });
      const [left, right] = sorted;
      const leftX = (left.landmarks[4].x + left.landmarks[8].x) / 2;
      const rightX = (right.landmarks[4].x + right.landmarks[8].x) / 2;
      const allPoints = [left.landmarks[4], left.landmarks[8], right.landmarks[4], right.landmarks[8]];
      const leftSpread = Math.abs(left.landmarks[4].y - left.landmarks[8].y);
      const rightSpread = Math.abs(right.landmarks[4].y - right.landmarks[8].y);
      const width = rightX - leftX;
      const top = Math.min(...allPoints.map(point => point.y));
      const bottom = Math.max(...allPoints.map(point => point.y));
      const height = bottom - top;
      const fingersReady = [left, right].every(hand => hand.gestures.indexExtended && hand.gestures.thumbExtended && !hand.gestures.pinching);

      if (fingersReady && leftSpread >= .065 && rightSpread >= .065 && width >= .18 && width <= .82
          && height >= .18 && height <= .82 && top >= .02 && bottom <= .98 && leftX >= .02 && rightX <= .98) {
        candidate = { x: leftX, y: top, w: width, h: height };
      }
    }

    if (candidate) {
      if (!this.frameState) {
        this.frameState = { ...candidate };
        this.stableSince = now;
      } else {
        const movement = Math.max(
          Math.abs(candidate.x - this.frameState.x), Math.abs(candidate.y - this.frameState.y),
          Math.abs(candidate.w - this.frameState.w), Math.abs(candidate.h - this.frameState.h)
        );
        if (movement > .022) this.stableSince = now;
        this.frameState.x = this.frameState.x * .68 + candidate.x * .32;
        this.frameState.y = this.frameState.y * .68 + candidate.y * .32;
        this.frameState.w = this.frameState.w * .68 + candidate.w * .32;
        this.frameState.h = this.frameState.h * .68 + candidate.h * .32;
      }
      this.lastFrameAt = now;
    }

    if (!this.frameState || now - this.lastFrameAt > 1600) return null;
    return {
      ...this.frameState,
      updatedAt: this.lastFrameAt,
      isStable: Boolean(candidate) && now - this.stableSince >= 450
    };
  }

  process(rawHands, now = performance.now()) {
    const currentIds = new Set(rawHands.map(hand => hand.id));
    this.handStates.forEach((state, id) => {
      if (!currentIds.has(id) && state.gestures.pinching) state.gestures.pinchEnded = true;
    });
    const hands = rawHands.map(hand => this.detectHand(hand, now));
    const pointing = hands.find(hand => hand.gestures.pointing);
    const control = pointing || hands[0] || null;
    const frame = this.detectFrame(hands, now);
    const pinching = hands.some(hand => hand.gestures.pinching);

    return {
      hands,
      control,
      point: control?.point || null,
      frame,
      anyPinchStarted: hands.some(hand => hand.gestures.pinchStarted),
      pinchStarted: Boolean(control?.gestures.pinchStarted),
      pinchEnded: Boolean(control?.gestures.pinchEnded || (this.previousPinching && !pinching)),
      pinching
    };
  }

  reset() {
    this.handStates.clear();
    this.frameState = null;
    this.stableSince = 0;
    this.lastFrameAt = 0;
    this.previousPinching = false;
  }

  rememberPinch(pinching) {
    this.previousPinching = pinching;
  }
}

window.GestureDetector = GestureDetector;
