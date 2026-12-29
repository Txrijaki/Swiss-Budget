import { normalizeLang } from '../../../js/core/state.mjs';

export const CANTON_NAMES = Object.freeze({
  AG: Object.freeze({ de: 'Aargau', fr: 'Argovie', it: 'Argovia', en: 'Aargau', ru: 'Ааргау' }),
  AI: Object.freeze({ de: 'Appenzell Innerrhoden', fr: 'Appenzell Rhodes-Intérieures', it: 'Appenzello Interno', en: 'Appenzell Innerrhoden', ru: 'Аппенцелль-Иннерроден' }),
  AR: Object.freeze({ de: 'Appenzell Ausserrhoden', fr: 'Appenzell Rhodes-Extérieures', it: 'Appenzello Esterno', en: 'Appenzell Ausserrhoden', ru: 'Аппенцелль-Ауссерроден' }),
  BE: Object.freeze({ de: 'Bern', fr: 'Berne', it: 'Berna', en: 'Bern', ru: 'Берн' }),
  BL: Object.freeze({ de: 'Basel-Landschaft', fr: 'Bâle-Campagne', it: 'Basilea Campagna', en: 'Basel-Landschaft', ru: 'Базель-Ланд' }),
  BS: Object.freeze({ de: 'Basel-Stadt', fr: 'Bâle-Ville', it: 'Basilea Città', en: 'Basel-Stadt', ru: 'Базель-Штадт' }),
  FR: Object.freeze({ de: 'Freiburg', fr: 'Fribourg', it: 'Friburgo', en: 'Fribourg', ru: 'Фрибур' }),
  GE: Object.freeze({ de: 'Genf', fr: 'Genève', it: 'Ginevra', en: 'Geneva', ru: 'Женева' }),
  GL: Object.freeze({ de: 'Glarus', fr: 'Glaris', it: 'Glarona', en: 'Glarus', ru: 'Гларус' }),
  GR: Object.freeze({ de: 'Graubünden', fr: 'Grisons', it: 'Grigioni', en: 'Graubünden', ru: 'Граубюнден' }),
  JU: Object.freeze({ de: 'Jura', fr: 'Jura', it: 'Giura', en: 'Jura', ru: 'Юра' }),
  LU: Object.freeze({ de: 'Luzern', fr: 'Lucerne', it: 'Lucerna', en: 'Lucerne', ru: 'Люцерн' }),
  NE: Object.freeze({ de: 'Neuenburg', fr: 'Neuchâtel', it: 'Neuchâtel', en: 'Neuchâtel', ru: 'Невшатель' }),
  NW: Object.freeze({ de: 'Nidwalden', fr: 'Nidwald', it: 'Nidvaldo', en: 'Nidwalden', ru: 'Нидвальден' }),
  OW: Object.freeze({ de: 'Obwalden', fr: 'Obwald', it: 'Obvaldo', en: 'Obwalden', ru: 'Обвальден' }),
  SG: Object.freeze({ de: 'St. Gallen', fr: 'Saint-Gall', it: 'San Gallo', en: 'St. Gallen', ru: 'Санкт-Галлен' }),
  SH: Object.freeze({ de: 'Schaffhausen', fr: 'Schaffhouse', it: 'Sciaffusa', en: 'Schaffhausen', ru: 'Шаффхаузен' }),
  SO: Object.freeze({ de: 'Solothurn', fr: 'Soleure', it: 'Soletta', en: 'Solothurn', ru: 'Золотурн' }),
  SZ: Object.freeze({ de: 'Schwyz', fr: 'Schwyz', it: 'Svitto', en: 'Schwyz', ru: 'Швиц' }),
  TG: Object.freeze({ de: 'Thurgau', fr: 'Thurgovie', it: 'Turgovia', en: 'Thurgau', ru: 'Тургау' }),
  TI: Object.freeze({ de: 'Tessin', fr: 'Tessin', it: 'Ticino', en: 'Ticino', ru: 'Тичино' }),
  UR: Object.freeze({ de: 'Uri', fr: 'Uri', it: 'Uri', en: 'Uri', ru: 'Ури' }),
  VD: Object.freeze({ de: 'Waadt', fr: 'Vaud', it: 'Vaud', en: 'Vaud', ru: 'Во' }),
  VS: Object.freeze({ de: 'Wallis', fr: 'Valais', it: 'Vallese', en: 'Valais', ru: 'Вале' }),
  ZG: Object.freeze({ de: 'Zug', fr: 'Zoug', it: 'Zugo', en: 'Zug', ru: 'Цуг' }),
  ZH: Object.freeze({ de: 'Zürich', fr: 'Zurich', it: 'Zurigo', en: 'Zurich', ru: 'Цюрих' }),
});

export function cantonDisplayName(code, lang = 'de') {
  const entry = CANTON_NAMES[code];
  if (!entry) return '';
  const safeLang = normalizeLang(lang);
  return entry[safeLang] ?? entry.de;
}

export function matchesCantonQuery(code, query) {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return true;
  if (String(code).toLowerCase().includes(q)) return true;
  const entry = CANTON_NAMES[code];
  if (!entry) return false;
  return Object.values(entry).some((name) => name.toLowerCase().includes(q));
}
