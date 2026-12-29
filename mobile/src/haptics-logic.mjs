export const HAPTIC_EVENTS = Object.freeze({
  selection: 'selection',
  impactLight: 'impactLight',
  impactMedium: 'impactMedium',
  success: 'success',
  goalComplete: 'goalComplete',
  holdComplete: 'holdComplete',
  warning: 'warning',
  error: 'error',
});

const THROTTLE_MS = 45;
const CRITICAL_EVENTS = new Set([
  HAPTIC_EVENTS.error,
  HAPTIC_EVENTS.holdComplete,
  HAPTIC_EVENTS.goalComplete,
]);

function safeInvoke(fn) {
  try {
    const result = fn?.();
    if (result && typeof result.catch === 'function') {
      result.catch(() => {});
    }
  } catch {
    // Gracefully ignore unsupported devices or haptic bridge failures.
  }
}

export function createHapticsController(adapter = {}, nowFn = () => Date.now(), scheduleFn = setTimeout) {
  let enabled = true;
  let lastEvent = null;
  let lastAt = -Infinity;

  function fire(event, runner) {
    if (!enabled) return false;
    const now = nowFn();
    if (!CRITICAL_EVENTS.has(event) && lastEvent === event && now - lastAt < THROTTLE_MS) {
      return false;
    }
    lastEvent = event;
    lastAt = now;
    safeInvoke(runner);
    return true;
  }

  return {
    setEnabled(value) {
      enabled = Boolean(value);
    },
    isEnabled() {
      return enabled;
    },
    selection() {
      return fire(HAPTIC_EVENTS.selection, () => adapter.selection?.());
    },
    impactLight() {
      return fire(HAPTIC_EVENTS.impactLight, () => adapter.impactLight?.());
    },
    impactMedium() {
      return fire(HAPTIC_EVENTS.impactMedium, () => adapter.impactMedium?.());
    },
    success() {
      return fire(HAPTIC_EVENTS.success, () => adapter.success?.());
    },
    goalComplete() {
      return fire(HAPTIC_EVENTS.goalComplete, () => {
        adapter.success?.();
        scheduleFn(() => {
          if (enabled) safeInvoke(() => adapter.impactLight?.());
        }, 120);
      });
    },
    holdComplete() {
      return fire(HAPTIC_EVENTS.holdComplete, () => adapter.warning?.());
    },
    warning() {
      return fire(HAPTIC_EVENTS.warning, () => adapter.warning?.());
    },
    error() {
      return fire(HAPTIC_EVENTS.error, () => adapter.error?.());
    },
  };
}
