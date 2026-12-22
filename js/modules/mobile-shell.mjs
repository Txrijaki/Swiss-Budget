const pageOrder = ['dashboard', 'budget', 'expenses', 'more'];
const excluded = [
  'input', 'select', 'textarea', 'button', 'a', 'summary', 'label', 'dialog',
  '[contenteditable]', '[draggable]', '[data-order-item]', '[data-no-swipe]',
  'svg', '.dash-ring', '.savings-plot', '.history-chart',
].join(',');

export const mobileLayout = matchMedia('(max-width: 1023px)');

// Sample a critically damped spring so release stays on the compositor and
// settles without showing empty space beyond the edge of either page.
const settleDuration = 260;
const springRest = 1 - 9 * Math.exp(-8);
const settleProgress = Array.from({ length: 17 }, (_, step) => {
  const time = step / 2;
  return (1 - (1 + time) * Math.exp(-time)) / springRest;
});

export function feedback() {
  // WebKit does not implement Vibration. A native adapter can replace this.
  navigator.vibrate?.(12);
}

export function bindMobileShell(viewport, { current, navigate, enabled, scrollPosition }) {
  const nav = document.getElementById('mobileNav');
  const curve = `linear(${settleProgress.map((progress) => progress.toFixed(5)).join(', ')})`;
  if (CSS.supports('transition-timing-function', curve)) nav.style.setProperty('--swipe-curve', curve);
  nav.style.setProperty('--swipe-duration', settleDuration + 'ms');
  let pointer, transition, frame;
  const section = (id) => document.getElementById('view-' + id);
  function horizontallyScrollable(target) {
    for (let element = target; element && element !== viewport; element = element.parentElement) {
      if (element.scrollWidth > element.clientWidth + 1 &&
          ['auto', 'scroll'].includes(getComputedStyle(element).overflowX)) return true;
    }
    return false;
  }

  function clear(gesture) {
    for (const view of [gesture?.front, gesture?.back]) {
      if (!view) continue;
      view.style.removeProperty('--swipe-x');
      view.classList.remove('swipe-moving', 'swipe-preview');
      if (view === gesture.back) {
        view.inert = false;
        view.removeAttribute('aria-hidden');
      }
    }
    nav.style.removeProperty('--gesture-tab');
    viewport.classList.remove('swiping', 'swipe-settling');
  }

  function cancel() {
    if (frame) cancelAnimationFrame(frame);
    frame = undefined;
    pointer && clear(pointer);
    pointer = undefined;
    if (transition) {
      const { animation, gesture } = transition;
      transition = undefined;
      for (const item of animation) item.cancel();
      clear(gesture);
    }
  }

  const apply = (gesture, distance) => {
    gesture.front.style.setProperty('--swipe-x', distance + 'px');
    gesture.back.style.setProperty('--swipe-x', distance + gesture.direction * gesture.width + 'px');
    nav.style.setProperty('--gesture-tab', gesture.index - distance / gesture.width);
  };

  viewport.addEventListener('pointerdown', (event) => {
    if (!mobileLayout.matches || !enabled() || transition || !event.isPrimary ||
        event.pointerType !== 'touch' || event.target.closest(excluded) || horizontallyScrollable(event.target) ||
        document.querySelector('dialog[open]') || document.activeElement?.matches('input, textarea, select, [contenteditable]') ||
        document.getSelection()?.type === 'Range') return;
    const index = pageOrder.indexOf(current());
    if (index < 0 || event.clientX < 28 || event.clientX > innerWidth - 28) return;
    pointer = {
      id: event.pointerId, x: event.clientX, y: event.clientY, start: event.timeStamp, index,
      width: viewport.clientWidth,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  });

  viewport.addEventListener('pointermove', (event) => {
    const gesture = pointer;
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.direction) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) return cancel();
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
      const direction = dx < 0 ? 1 : -1;
      const next = pageOrder[gesture.index + direction];
      if (!next) return cancel();
      Object.assign(gesture, { direction, next, front: section(pageOrder[gesture.index]), back: section(next) });
      viewport.setPointerCapture(event.pointerId);
      if (!gesture.reducedMotion) {
        viewport.classList.add('swiping');
        gesture.front.classList.add('swipe-moving');
        gesture.back.classList.add('swipe-preview', 'swipe-moving');
        gesture.back.scrollTop = scrollPosition(next);
        gesture.back.inert = true;
        gesture.back.setAttribute('aria-hidden', 'true');
      }
    }
    gesture.distance = -gesture.direction * Math.min(gesture.width, Math.max(0, -gesture.direction * dx));
    if (!gesture.reducedMotion && !frame) frame = requestAnimationFrame(() => {
      frame = undefined;
      if (pointer === gesture) apply(gesture, gesture.distance);
    });
  });

  viewport.addEventListener('pointerup', (event) => {
    const gesture = pointer;
    if (!gesture || gesture.id !== event.pointerId) return;
    pointer = undefined;
    if (!gesture.direction) return;
    const distance = Math.abs(gesture.distance);
    const speed = distance / Math.max(1, event.timeStamp - gesture.start);
    const commit = distance > gesture.width * .30 || (distance > 42 && speed > .48);
    if (gesture.reducedMotion || !gesture.front.animate) {
      clear(gesture);
      if (commit) navigate(gesture.next);
      return;
    }
    apply(gesture, gesture.distance);
    const end = commit ? -gesture.direction * gesture.width : 0;
    const offset = gesture.direction * gesture.width;
    const animate = (element, from, to) => element.animate(
      settleProgress.map((progress) => ({ transform: `translate3d(${from + (to - from) * progress}px,0,0)` })),
      { duration: settleDuration, fill: 'forwards' },
    );
    const animation = [animate(gesture.front, gesture.distance, end), animate(gesture.back, gesture.distance + offset, end + offset)];
    nav.style.setProperty('--gesture-tab', gesture.index + (commit ? gesture.direction : 0));
    viewport.classList.replace('swiping', 'swipe-settling');
    const active = transition = { animation, gesture };
    animation[0].finished.then(() => {
      if (transition !== active) return;
      cancel();
      if (commit) navigate(gesture.next);
    }, () => {});
  });
  viewport.addEventListener('pointercancel', cancel);
  viewport.addEventListener('lostpointercapture', (event) => {
    // Implicit capture moves from the child to the viewport. Only the
    // viewport losing capture ends its active gesture.
    if (event.target === viewport && pointer) cancel();
  });
  mobileLayout.addEventListener('change', cancel);

  const syncViewport = () => {
    const visible = window.visualViewport;
    if (!visible || !mobileLayout.matches) return;
    const height = Math.round(visible.height);
    document.documentElement.style.setProperty('--visible-height', height + 'px');
    document.documentElement.style.setProperty('--visible-top', Math.round(visible.offsetTop) + 'px');
    const typing = document.activeElement?.matches('input:not([type=checkbox]), textarea, [contenteditable]');
    document.documentElement.dataset.keyboard = String(!!typing && innerHeight - height > 110);
  };
  window.visualViewport?.addEventListener('resize', syncViewport);
  window.visualViewport?.addEventListener('scroll', syncViewport);
  window.addEventListener('resize', syncViewport);
  document.addEventListener('focusin', syncViewport);
  document.addEventListener('focusout', () => requestAnimationFrame(syncViewport));
  document.addEventListener('focusin', (event) => {
    const field = event.target.closest?.('.arctic-dialog input, .arctic-dialog select, .arctic-dialog textarea, .arctic-dialog [contenteditable]');
    if (!field) return;
    requestAnimationFrame(() => {
      syncViewport();
      field.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
    });
  });
  syncViewport();
  return { cancel };
}
