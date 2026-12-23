import type { GearCategory, PosterMetric, RunFeeling } from '../models/index';
import { GEAR_CATEGORY_LABELS } from '../services/gear-schema';
import { FEELING_LABELS } from '../utils/format';
import { formatDateCn, parseDateKey, weekdayCn } from '../utils/date';
import { en, zh, type MessageKey } from './messages';

export type Locale = 'zh' | 'en';

export function normalizeLocale(language?: string): Locale {
  return /^en(?:[-_]|$)/i.test(language?.trim() ?? '') ? 'en' : 'zh';
}

/** WeChat's language, not a separate product preference or storage setting. */
export function currentLocale(): Locale {
  const language = wx.getAppBaseInfo?.()?.language ?? wx.getSystemInfoSync?.()?.language;
  return normalizeLocale(language);
}

function viewMessages(locale: Locale) {
  const m = locale === 'en' ? en : zh;
  const category: Record<GearCategory, string> =
    locale === 'en'
      ? {
          shoes: 'Shoes',
          top: 'Top',
          bottom: 'Bottoms',
          hat: 'Hat',
          watch: 'Watch',
          glasses: 'Glasses',
          socks: 'Socks',
          other: 'Other',
        }
      : GEAR_CATEGORY_LABELS;
  const feeling: Record<RunFeeling, string> =
    locale === 'en' ? { 1: 'Easy', 2: 'Comfy', 3: 'Steady', 4: 'Hard', 5: 'Max' } : FEELING_LABELS;
  const metric: Record<PosterMetric, string> = {
    time: m.metricTime,
    pace: m.metricPace,
    feeling: m.metricFeeling,
    temperature: m.metricTemp,
    heartRate: m.heartRate,
    ascent: m.ascent,
  };
  return {
    ...m,
    categoryNames: category,
    feeling,
    metric,
    photoFilters:
      locale === 'en'
        ? {
            original: 'Original',
            dusk: 'Dusk',
            pan: 'Pan',
            light: 'Glow',
            trail: 'Echo',
            film: 'Soft Film',
          }
        : {
            original: '原图',
            dusk: '暮色',
            pan: '追风',
            light: '流光',
            trail: '余影',
            film: '柔焦胶片',
          },
    corner: {
      'top-left': m.topLeft,
      'top-right': m.topRight,
      'bottom-left': m.bottomLeft,
      'bottom-right': m.bottomRight,
    },
    brandMode: { logo: m.brandLogo, name: m.brandName, hidden: m.brandHidden },
    panel: { layout: m.layout, photo: m.photo, data: m.data, gear: m.gear },
  };
}

const views = { zh: viewMessages('zh'), en: viewMessages('en') };
export function localeUi(locale = currentLocale()) {
  return { locale, m: views[locale] };
}
export const initialLocale = localeUi('zh');
export type LocaleUi = ReturnType<typeof localeUi>;

export function t(
  key: MessageKey,
  params: Record<string, string | number> = {},
  locale = currentLocale(),
): string {
  return views[locale][key].replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

/** Re-label previously shown static interface notices when a hidden page resumes. */
export function translateNotice(message: string, previous: Locale, next: Locale) {
  if (!message || previous === next) return message;
  const catalog = previous === 'en' ? en : zh;
  const key = (Object.keys(catalog) as MessageKey[]).find(
    (candidate) => catalog[candidate] === message,
  );
  return key ? t(key, {}, next) : message;
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dateUi(key: string, locale = currentLocale()) {
  if (locale === 'zh') return { dateLabel: formatDateCn(key), weekday: weekdayCn(key) };
  const date = parseDateKey(key);
  return {
    dateLabel: `${months[date.getMonth()]} ${date.getDate()}`,
    weekday: weekdays[date.getDay()],
  };
}
