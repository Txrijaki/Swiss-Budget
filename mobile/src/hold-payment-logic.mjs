export const HOLD_REVERSE_MS = 1000;

// Deterministic press-and-hold state machine for inline payment reversal.
// Guarantees single execution at durationMs, midpoint feedback at 50%,
// and clean cancellation on early release, gesture interrupt, backgrounding, or unmount.
export function createHoldProgressController({
  durationMs = HOLD_REVERSE_MS,
  nowFn = () => Date.now(),
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  onStart,
  onMidpoint,
  onComplete,
  onCancel,
} = {}) {
  let holding = false;
  let completed = false;
  let startTime = 0;
  let midFired = false;
  let midTimer = null;
  let completeTimer = null;

  function clearTimers() {
    if (midTimer !== null) {
      clearTimer(midTimer);
      midTimer = null;
    }
    if (completeTimer !== null) {
      clearTimer(completeTimer);
      completeTimer = null;
    }
  }

  function start() {
    if (holding) return false;
    clearTimers();
    holding = true;
    completed = false;
    midFired = false;
    startTime = nowFn();
    onStart?.();

    const half = Math.round(durationMs * 0.5);
    if (onMidpoint && half > 0) {
      midTimer = setTimer(() => {
        midTimer = null;
        if (holding && !completed && !midFired) {
          midFired = true;
          onMidpoint();
        }
      }, half);
    }

    completeTimer = setTimer(() => {
      completeTimer = null;
      if (!holding || completed) return;
      holding = false;
      completed = true;
      onComplete?.();
    }, durationMs);

    return true;
  }

  function cancel({ silent = false } = {}) {
    const wasActive = holding && !completed;
    const elapsed = wasActive ? Math.max(0, nowFn() - startTime) : 0;
    clearTimers();
    holding = false;
    if (wasActive && !silent) {
      onCancel?.(elapsed);
    }
    return wasActive;
  }

  function elapsedRatio() {
    if (completed) return 1;
    if (!holding) return 0;
    const elapsed = Math.max(0, nowFn() - startTime);
    return Math.min(1, elapsed / durationMs);
  }

  return {
    start,
    cancel,
    isHolding: () => holding,
    isCompleted: () => completed,
    elapsedRatio,
  };
}
