import test from 'node:test';
import assert from 'node:assert/strict';
import { createHapticsController } from '../../mobile/src/haptics-logic.mjs';
import {
  isValidPeriodRange,
  monthCalendarDays,
  recentMonths,
  shiftDate,
  shiftMonth,
} from '../../mobile/src/date-picker-logic.mjs';
import {
  buildBarSeries,
  buildDonutSegments,
  buildSavingsLinePoints,
  categoryColor,
} from '../../mobile/src/charts-logic.mjs';
import {
  clampDragOffset,
  isEdgeTouch,
  resolveSwipeTarget,
  shouldCaptureHorizontalSwipe,
} from '../../mobile/src/gesture-logic.mjs';
import {
  resolveGlassQuality,
  resolveHapticsEnabled,
} from '../../mobile/src/settings.mjs';

test('4.8B haptics controller respects enable toggle, deduplicates rapid events, and catches errors', () => {
  const calls = [];
  const scheduled = [];
  let now = 100;
  const ctrl = createHapticsController(
    {
      selection: () => calls.push('selection'),
      impactLight: () => calls.push('impactLight'),
      impactMedium: () => calls.push('impactMedium'),
      success: () => calls.push('success'),
      warning: () => calls.push('warning'),
      error: () => {
        calls.push('error');
        throw new Error('Unsupported device');
      },
    },
    () => now,
    (fn) => scheduled.push(fn),
  );

  assert.equal(ctrl.selection(), true);
  now = 120;
  assert.equal(ctrl.selection(), false); // throttled within 45ms
  now = 160;
  assert.equal(ctrl.selection(), true);
  assert.equal(ctrl.error(), true); // error bypasses throttle and never throws
  assert.equal(ctrl.goalComplete(), true);
  scheduled.shift()?.();
  assert.deepEqual(calls, ['selection', 'selection', 'error', 'success', 'impactLight']);

  ctrl.setEnabled(false);
  assert.equal(ctrl.isEnabled(), false);
  assert.equal(ctrl.impactMedium(), false);
  assert.equal(ctrl.holdComplete(), false);
  assert.equal(calls.length, 5);
});

test('4.8B date picker helpers stay strictly UTC and Monday-first', () => {
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftDate('2026-03-01', -1), '2026-02-28');
  assert.equal(isValidPeriodRange('2026-01', '2026-03'), true);
  assert.equal(isValidPeriodRange('2026-05', '2026-03'), false);
  assert.equal(recentMonths('2026-03', 3).join(','), '2026-03,2026-02,2026-01');

  // Dec 2026 starts on Tuesday -> 1 leading null cell in Monday-first calendar
  const dec = monthCalendarDays('2026-12');
  assert.equal(dec.length % 7, 0);
  assert.equal(dec[0], null);
  assert.equal(dec[1], '2026-12-01');
  assert.ok(dec.includes('2026-12-31'));
});

test('4.8B chart geometry handles empty, single-point, flat, null-gap, and negative series', () => {
  assert.equal(categoryColor('sys-food'), categoryColor('food'));
  assert.equal(categoryColor('income-salary'), categoryColor('income-bonus'));
  assert.match(categoryColor('custom-abc'), /^#[0-9a-f]{6}$/i);

  assert.deepEqual(buildDonutSegments([], 0), []);
  const segs = buildDonutSegments(
    [
      { id: 'food', amount: 300 },
      { id: 'housing', amount: 700 },
    ],
    1000,
  );
  assert.equal(segs.length, 2);
  assert.equal(Math.round(segs[0].percent), 30);
  assert.equal(Math.round(segs[1].percent), 70);
  assert.ok(segs[1].dashOffset < 0);

  const emptyLine = buildSavingsLinePoints([{ month: '2026-01', actual: null }], 300, 120);
  assert.equal(emptyLine.hasData, false);

  const gappedLine = buildSavingsLinePoints(
    [
      { month: '2026-01', actual: 100 },
      { month: '2026-02', actual: null },
      { month: '2026-03', actual: 100 },
      { month: '2026-04', actual: 250 },
    ],
    300,
    120,
  );
  assert.equal(gappedLine.hasData, true);
  assert.equal(gappedLine.segments.length, 2);
  assert.equal(gappedLine.areaPaths.length, 1);

  const bars = buildBarSeries(
    [
      { key: 'a', label: 'A', value: 500 },
      { key: 'b', label: 'B', value: -200 },
      { key: 'c', label: 'C', value: 0 },
    ],
    300,
    120,
  );
  assert.equal(bars.hasData, true);
  assert.equal(bars.bars[0].positive, true);
  assert.equal(bars.bars[1].positive, false);
  assert.equal(bars.bars[2].height, 0);
});

test('4.8B gesture helpers enforce edge guard, horizontal intent, rubber-band, and swipe thresholds', () => {
  assert.equal(isEdgeTouch(10, 390), true);
  assert.equal(isEdgeTouch(380, 390), true);
  assert.equal(isEdgeTouch(195, 390), false);

  assert.equal(shouldCaptureHorizontalSwipe(30, 5), true);
  assert.equal(shouldCaptureHorizontalSwipe(10, 30), false);

  assert.ok(clampDragOffset(0, 4, 100) < 100);
  assert.equal(clampDragOffset(1, 4, 100), 100);
  assert.ok(clampDragOffset(3, 4, -100) > -100);

  assert.equal(resolveSwipeTarget(1, 4, -120, 0, 390), 2);
  assert.equal(resolveSwipeTarget(1, 4, 120, 0, 390), 0);
  assert.equal(resolveSwipeTarget(1, 4, -20, -0.6, 390), 2);
  assert.equal(resolveSwipeTarget(1, 4, -20, 0, 390), 1);
  assert.equal(resolveSwipeTarget(0, 4, 200, 1.0, 390), 0);
});

test('4.8B settings helpers resolve glass quality and haptics default safely', () => {
  assert.equal(resolveGlassQuality('full', true).useBlur, true);
  assert.equal(resolveGlassQuality('auto', true).lite, true);
  assert.equal(resolveGlassQuality('auto', false).useBlur, true);
  assert.equal(resolveGlassQuality('lite', false).useBlur, false);

  assert.equal(resolveHapticsEnabled({}), true);
  assert.equal(resolveHapticsEnabled({ nativeUi: { haptics: false } }), false);
  assert.equal(resolveHapticsEnabled({ nativeUi: { haptics: true } }), true);
});

import { createHoldProgressController } from '../../mobile/src/hold-payment-logic.mjs';
import { dockProgressToOffset } from '../../mobile/src/gesture-logic.mjs';
import { resolveActiveTab, resolveBackAction } from '../../mobile/src/shell-helpers.mjs';
import { formatMonthLong, formatMonthShort } from '../../mobile/src/date-picker-logic.mjs';
import { formatDate } from '../../mobile/src/expenses.mjs';

test('4.8B refinement: inline hold controller guarantees single completion, midpoint, and clean cancel', () => {
  let now = 0;
  let seq = 1;
  const timers = new Map();
  const events = [];
  const ctrl = createHoldProgressController({
    durationMs: 1000,
    nowFn: () => now,
    setTimer: (fn, ms) => {
      const id = seq++;
      timers.set(id, { fn, at: now + ms });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
    onStart: () => events.push('start'),
    onMidpoint: () => events.push('mid'),
    onComplete: () => events.push('complete'),
    onCancel: (elapsed) => events.push(`cancel:${elapsed}`),
  });

  // Early release cancels cleanly without completing.
  assert.equal(ctrl.start(), true);
  now = 250;
  assert.equal(ctrl.elapsedRatio(), 0.25);
  assert.equal(ctrl.cancel(), true);
  assert.equal(timers.size, 0);
  assert.deepEqual(events, ['start', 'cancel:250']);

  // Full hold fires midpoint once and complete strictly once.
  events.length = 0;
  now = 1000;
  assert.equal(ctrl.start(), true);
  now = 1500;
  for (const [id, entry] of [...timers]) {
    if (entry.at <= now) { timers.delete(id); entry.fn(); }
  }
  now = 2000;
  for (const [id, entry] of [...timers]) {
    if (entry.at <= now) { timers.delete(id); entry.fn(); }
  }
  assert.equal(ctrl.cancel(), false); // already completed
  assert.deepEqual(events, ['start', 'mid', 'complete']);

  // Silent cancel on scroll interrupt / background suppresses onCancel callback.
  events.length = 0;
  now = 3000;
  ctrl.start();
  now = 3400;
  ctrl.cancel({ silent: true });
  assert.deepEqual(events, ['start']);
});

test('4.8B refinement: dock progress clamping, payroll subroute back stack, and cached formatters', () => {
  assert.equal(dockProgressToOffset(0, 0.5, 80, 4), 40);
  assert.equal(dockProgressToOffset(3, 0.4, 80, 4), 240); // clamped to last tab
  assert.equal(dockProgressToOffset(-1, 0, 80, 4), 0); // clamped to first tab
  assert.equal(dockProgressToOffset(1, 0, 0, 4), 0);

  assert.equal(resolveActiveTab('payroll'), 'more');
  assert.deepEqual(resolveBackAction({ route: 'payroll', creatingProfile: false }), {
    type: 'navigate',
    route: 'settings',
  });

  // Verify repeated calls return consistent UTC formatted outputs.
  assert.equal(formatMonthShort('2026-12', 'de'), formatMonthShort('2026-12', 'de'));
  assert.equal(formatMonthLong('2026-12', 'ru'), formatMonthLong('2026-12', 'ru'));
  assert.equal(formatDate('2026-12-01', 'de'), formatDate('2026-12-01', 'de'));
});
