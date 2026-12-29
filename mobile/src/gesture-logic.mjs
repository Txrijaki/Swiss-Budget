export const EDGE_GUARD_PX = 28;
const RUBBER_BAND_FACTOR = 0.28;
const SWIPE_DISTANCE_RATIO = 0.22;
const SWIPE_VELOCITY_THRESHOLD = 0.45;

export function isEdgeTouch(pageX, width, margin = EDGE_GUARD_PX) {
  if (!Number.isFinite(pageX) || !Number.isFinite(width) || width <= 0) return false;
  return pageX <= margin || pageX >= width - margin;
}

export function shouldCaptureHorizontalSwipe(dx, dy) {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  return absX > 12 && absX > absY * 1.45;
}

export function clampDragOffset(activeIndex, count, dx) {
  if (count <= 1) return dx * RUBBER_BAND_FACTOR;
  if (activeIndex <= 0 && dx > 0) return dx * RUBBER_BAND_FACTOR;
  if (activeIndex >= count - 1 && dx < 0) return dx * RUBBER_BAND_FACTOR;
  return dx;
}

export function resolveSwipeTarget(activeIndex, count, dx, vx, width) {
  if (count <= 1 || !(width > 0)) return activeIndex;
  const distThreshold = width * SWIPE_DISTANCE_RATIO;
  if (dx < -distThreshold || vx < -SWIPE_VELOCITY_THRESHOLD) {
    return Math.min(count - 1, activeIndex + 1);
  }
  if (dx > distThreshold || vx > SWIPE_VELOCITY_THRESHOLD) {
    return Math.max(0, activeIndex - 1);
  }
  return activeIndex;
}

export function dockProgressToOffset(position = 0, offset = 0, itemWidth = 0, count = 4) {
  if (!(itemWidth > 0) || count <= 1) return 0;
  const maxIndex = count - 1;
  const raw = Number(position) + Number(offset);
  if (!Number.isFinite(raw)) return 0;
  const clamped = Math.max(0, Math.min(maxIndex, raw));
  return clamped * itemWidth;
}
