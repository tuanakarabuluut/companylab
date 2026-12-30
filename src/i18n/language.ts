import { createContext, useContext } from 'react';
import { DAY } from '../simulation/config';
import type { Actor, Minutes } from '../simulation/types';
import { en } from './en';
import { tr, type Texts } from './tr';

export type Language = 'tr' | 'en';

const CALENDAR_DAY = 24 * 60;
const STORAGE_KEY = 'companylab.language';

export interface Localisation {
  texts: Texts;
  money(value: number): string;
  number(value: number, digits?: number): string;
  percent(share: number, digits?: number): string;
  /** Working time, where a day has eight hours. */
  duration(minutes: Minutes): string;
  /** Real time from an imported log, where a day has 24 hours. */
  calendarDuration(minutes: number): string;
  actor(actor: Actor): string;
}

const cache: Record<Language, Localisation> = { tr: localise(tr), en: localise(en) };

export const LanguageContext = createContext<Localisation>(cache.tr);
export const useLanguage = () => useContext(LanguageContext);
export const getLocalisation = (language: Language) => cache[language];

export function loadLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'tr' || saved === 'en') return saved;
  } catch {
    // Storage can be blocked by the browser. The choice then lasts for this visit only.
  }
  return navigator.language.startsWith('tr') ? 'tr' : 'en';
}

export function saveLanguage(language: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // See loadLanguage.
  }
}

function localise(texts: Texts): Localisation {
  const { locale } = texts;
  const currency = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'TRY',
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  });
  const number = (value: number, digits = 0) =>
    value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

  return {
    texts,
    number,
    money: (value) => currency.format(value),
    percent: (value, digits = 0) =>
      value.toLocaleString(locale, {
        style: 'percent',
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
    calendarDuration: (minutes) =>
      minutes >= CALENDAR_DAY
        ? texts.days(number(minutes / CALENDAR_DAY, 1))
        : texts.hours(number(minutes / 60, 1)),
    duration: (minutes) =>
      minutes >= DAY ? texts.days(number(minutes / DAY, 1)) : texts.hours(number(minutes / 60, 1)),
    actor: (actor) =>
      actor === 'requester' || actor === 'supplier' ? texts.actors[actor] : texts.workers[actor],
  };
}
