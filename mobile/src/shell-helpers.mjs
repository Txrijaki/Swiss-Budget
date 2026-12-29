import { zurichDate } from '../../js/core/index.mjs';

export const MAIN_TABS = ['home', 'budget', 'expenses', 'more'];
export const MORE_SUBROUTES = ['history', 'goals', 'settings', 'payroll'];

export function resolveActiveTab(route) {
  return MAIN_TABS.includes(route) ? route : 'more';
}

export function resolveBackAction({ route, creatingProfile }) {
  if (creatingProfile) return { type: 'cancel-profile' };
  if (route === 'payroll') return { type: 'navigate', route: 'settings' };
  if (MORE_SUBROUTES.includes(route)) return { type: 'navigate', route: 'more' };
  if (route !== 'home') return { type: 'navigate', route: 'home' };
  return { type: 'exit' };
}

export function createRequestGuard() {
  let token = 0;
  return {
    next() {
      token += 1;
      return token;
    },
    isCurrent(candidate) {
      return candidate === token;
    },
    invalidate() {
      token += 1;
    },
  };
}

export function needsMonthRollover(observedMonth, now = new Date()) {
  const currentMonth = zurichDate(now).slice(0, 7);
  return {
    currentMonth,
    shouldRollover: Boolean(observedMonth && observedMonth < currentMonth),
  };
}

export function removeProfileFromState(state, profileId) {
  if (!state || !Array.isArray(state.profiles) || state.profiles.length <= 1) {
    return { nextState: state, removed: false };
  }
  const exists = state.profiles.some((p) => p.id === profileId);
  if (!exists) {
    return { nextState: state, removed: false };
  }
  const profiles = state.profiles.filter((p) => p.id !== profileId);
  const activeProfileId =
    state.activeProfileId === profileId ? profiles[0].id : state.activeProfileId;
  const history = Array.isArray(state.history)
    ? state.history.filter((row) => row.profileId !== profileId)
    : [];
  return {
    removed: true,
    nextState: {
      ...state,
      profiles,
      activeProfileId,
      history,
    },
  };
}
