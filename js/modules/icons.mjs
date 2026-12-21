// Small local outline icon set, shared by navigation and categories.
const paths = {
  income: '<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  theme: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  home: '<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-6h6v6"/>',
  budget: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M7 14h4m-4 3h7"/>',
  expenses: '<path d="M4 5h16M4 10h16M4 15h16M4 20h16"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  goals: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/><circle cx="12" cy="12" r="7"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  food: '<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3c-3 3-3 8 1 8v10M18 3v8"/>',
  restaurants: '<path d="M4 14h16a7 7 0 0 1-14 0M3 19h18M8 3v5m4-5v5m4-5v5"/>',
  transport: '<rect x="4" y="4" width="16" height="14" rx="3"/><path d="M4 12h16M7 18v2m10-2v2M8 15h.01M16 15h.01"/>',
  health: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  insurance: '<path d="m12 3 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6z"/><path d="m9 12 2 2 4-4"/>',
  communication: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/>',
  leisure: '<path d="m12 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  sport: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  clothing: '<path d="m8 3 4 2 4-2 5 4-3 4-2-1v11H8V10l-2 1-3-4z"/>',
  education: '<path d="M3 5c4-2 7-1 9 1 2-2 5-3 9-1v14c-4-2-7-1-9 1-2-2-5-3-9-1zM12 6v14"/>',
  subscriptions: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
  care: '<path d="M12 3c-2 4-6 7-6 11a6 6 0 0 0 12 0c0-4-4-7-6-11z"/>',
  gifts: '<rect x="4" y="10" width="16" height="11" rx="1"/><path d="M3 7h18v3H3zM12 7v14M12 7C5 7 7 2 10 4c1 1 2 3 2 3zm0 0c7 0 5-5 2-3-1 1-2 3-2 3z"/>',
  taxes: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6m-6 4h3"/>',
  other: '<circle cx="12" cy="12" r="9"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
};
export function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[name] ?? paths.other}</svg>`;
}
