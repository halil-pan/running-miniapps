import { t } from '../i18n/index';
import type {
  DayEntry,
  GearItem,
  PhotoMeta,
  PosterLayout,
  PosterMetric,
  PosterTemplate,
  Profile,
  RunRecord,
} from '../models/index';
import { DEMO_GEAR_ID_SET } from '../data/demo';
import { findBrand } from '../data/brands';
import { GEAR_SCHEMA_VERSION, GEAR_CATEGORY_ACCENT, migrateGearStore } from './gear-schema';

const PREFIX = 'rotd:v1:';
/** 旧版装备库：直接存 GearItem[]，只读兼容，不再写入 */
const GEAR_KEY_V1 = `${PREFIX}gear`;
/** 新版装备库：{ schemaVersion, items } */
const GEAR_KEY = `${PREFIX}gear:v2`;
const PROFILE_KEY = `${PREFIX}profile`;

export type GearInput = Omit<GearItem, 'id' | 'archived' | 'createdAt'>;

interface StoredGearLibrary {
  schemaVersion?: number;
  items?: unknown;
  deletedIds?: unknown;
}

function dayStorageKey(date: string): string {
  return `${PREFIX}day:${date}`;
}

function read<T>(key: string): T | null {
  try {
    const value = wx.getStorageSync<T>(key);
    return value === '' || value === undefined || value === null ? null : value;
  } catch (_error) {
    return null;
  }
}

function write<T>(key: string, value: T): boolean {
  try {
    wx.setStorageSync(key, value);
    return true;
  } catch (_error) {
    wx.showToast({ title: t('localSaveFailed'), icon: 'none' });
    return false;
  }
}

function defaultEntry(): DayEntry {
  return {
    run: null,
    gearIds: [],
    template: 'day',
    showNickname: true,
  };
}

function deletedGearIds(): string[] {
  const ids = read<StoredGearLibrary>(GEAR_KEY)?.deletedIds;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
}

function withoutDeletedGear(entry: DayEntry): DayEntry {
  const deleted = new Set(deletedGearIds());
  const gearIds = Array.isArray(entry.gearIds)
    ? entry.gearIds.filter((id) => !deleted.has(id))
    : [];
  const posterGearIds = Array.isArray(entry.posterGearIds)
    ? entry.posterGearIds.filter((id) => !deleted.has(id))
    : undefined;
  const result = { ...entry, gearIds };
  if (posterGearIds) result.posterGearIds = posterGearIds;
  else delete result.posterGearIds;
  return result;
}

export function getDayEntry(date: string): DayEntry {
  const stored = read<DayEntry>(dayStorageKey(date));
  if (!stored) {
    return defaultEntry();
  }
  return withoutDeletedGear({ ...defaultEntry(), ...stored });
}

export function saveDayEntry(date: string, entry: DayEntry): boolean {
  return write(dayStorageKey(date), withoutDeletedGear(entry));
}

export function saveRun(date: string, run: RunRecord): boolean {
  const entry = getDayEntry(date);
  return saveDayEntry(date, { ...entry, run });
}

/** 配图跟随当天记录保留；`null` 表示移除 */
export function saveDayPhoto(date: string, photo: PhotoMeta | null): boolean {
  const entry = getDayEntry(date);
  if (!photo) {
    const next: DayEntry = { ...entry };
    delete next.photo;
    return saveDayEntry(date, next);
  }
  return saveDayEntry(date, { ...entry, photo });
}

/** 所有已写入 Storage 的日期 key（用于配图容量兜底） */
export function listDayDates(): string[] {
  try {
    const info = wx.getStorageInfoSync();
    return info.keys
      .filter((key) => key.startsWith(`${PREFIX}day:`))
      .map((key) => key.slice(`${PREFIX}day:`.length))
      .sort();
  } catch (_error) {
    return [];
  }
}

export function saveGearSelection(date: string, gearIds: string[]): void {
  const entry = getDayEntry(date);
  saveDayEntry(date, { ...entry, gearIds });
}

const LEGACY_POSTER_GEAR_LIMIT = 3;
export const MAX_POSTER_GEAR = 6;

export function getPosterGearIds(entry: DayEntry): string[] {
  const limit = entry.posterGearIds ? MAX_POSTER_GEAR : LEGACY_POSTER_GEAR_LIMIT;
  return [...new Set(entry.posterGearIds ?? entry.gearIds)].slice(0, limit);
}

export function savePosterGear(date: string, ids: string[]): void {
  const entry = getDayEntry(date);
  saveDayEntry(date, { ...entry, posterGearIds: [...new Set(ids)].slice(0, MAX_POSTER_GEAR) });
}

export function savePosterMetrics(date: string, posterMetrics: PosterMetric[]): void {
  const entry = getDayEntry(date);
  saveDayEntry(date, { ...entry, posterMetrics });
}

export function savePosterLayout(date: string, posterLayout: PosterLayout): void {
  saveDayEntry(date, { ...getDayEntry(date), posterLayout });
}

export function saveTemplate(date: string, template: PosterTemplate): void {
  const entry = getDayEntry(date);
  saveDayEntry(date, { ...entry, template });
}

export function saveShowNickname(date: string, showNickname: boolean): void {
  const entry = getDayEntry(date);
  saveDayEntry(date, { ...entry, showNickname });
}

export function clearDayEntry(date: string): void {
  try {
    wx.removeStorageSync(dayStorageKey(date));
  } catch (_error) {
    wx.showToast({ title: t('clearFailed'), icon: 'none' });
  }
}

function saveGearLibrary(items: GearItem[], deletedIds = deletedGearIds()): boolean {
  return write(GEAR_KEY, {
    schemaVersion: GEAR_SCHEMA_VERSION,
    items,
    ...(deletedIds.length ? { deletedIds: [...new Set(deletedIds)] } : {}),
  });
}

/**
 * 读取装备库（含已归档）。
 *
 * - 优先读 `rotd:v1:gear:v2`；
 * - 没有 v2 时读旧 `rotd:v1:gear`（GearItem[]）并迁移，写回 v2 但保留旧 key，
 *   这样回退到旧版本小程序时数据还在；
 * - 不缓存：Storage 是同步内存读取，单个装备库也就几十条，每次重读比
 *   维护跨页缓存更不容易和页面状态脱节。
 */
export function getGearLibrary(): GearItem[] {
  const stored = read<StoredGearLibrary>(GEAR_KEY);
  const legacy = stored ? null : read<unknown>(GEAR_KEY_V1);
  const source = stored ?? legacy;

  if (source === null) {
    return [];
  }

  const { store, changed } = migrateGearStore(source);
  const deleted = new Set(deletedGearIds());
  const items = store.items.filter((item) => !deleted.has(item.id));
  if (changed || legacy || items.length !== store.items.length) {
    // 迁移结果落盘到 v2，旧 key 原样保留
    saveGearLibrary(items);
  }
  return items;
}

/** 列表用：过滤掉已归档的装备 */
export function getActiveGearLibrary(): GearItem[] {
  return getGearLibrary().filter((item) => !item.archived);
}

export function findGear(id: string): GearItem | undefined {
  return getGearLibrary().find((item) => item.id === id);
}

export function addGear(input: GearInput): GearItem {
  const brand = findBrand(input.brand);
  const library = getGearLibrary();
  const reserved = new Set([...library.map((item) => item.id), ...deletedGearIds()]);
  const baseId = `gear-${Date.now().toString(36)}`;
  let id = baseId;
  for (let suffix = 1; reserved.has(id); suffix++) id = `${baseId}-${suffix}`;
  const item: GearItem = {
    ...input,
    brand: input.brand.trim() || '自有装备',
    brandId: input.brandId ?? brand?.id,
    accent: input.accent || GEAR_CATEGORY_ACCENT[input.category],
    id,
    createdAt: new Date().toISOString(),
  };
  saveGearLibrary([...library, item]);
  return item;
}

export function updateGear(id: string, patch: Partial<GearInput>): GearItem | null {
  const library = getGearLibrary();
  const index = library.findIndex((item) => item.id === id);
  if (index < 0) {
    return null;
  }

  const current = library[index];
  const brand = patch.brand === undefined ? current.brand : patch.brand.trim() || '自有装备';
  const brandId =
    patch.brandId !== undefined
      ? patch.brandId
      : patch.brand === undefined
        ? current.brandId
        : findBrand(brand)?.id;
  const category = patch.category ?? current.category;
  const next: GearItem = {
    ...current,
    ...patch,
    brand,
    brandId,
    category,
    accent: patch.accent ?? (patch.category ? GEAR_CATEGORY_ACCENT[category] : current.accent),
  };

  const items = [...library];
  items[index] = next;
  return saveGearLibrary(items) ? next : null;
}

/** 归档可恢复，保留历史海报的引用。 */
export function archiveGear(id: string): void {
  setArchived(id, true);
}

export function restoreGear(id: string): void {
  setArchived(id, false);
}

function setArchived(id: string, archived: boolean): void {
  const items = getGearLibrary().map((item) => {
    if (item.id !== id) {
      return item;
    }
    const next: GearItem = { ...item };
    if (archived) {
      next.archived = true;
    } else {
      delete next.archived;
    }
    return next;
  });
  saveGearLibrary(items);
}

export function getProfile(): Profile {
  return read<Profile>(PROFILE_KEY) ?? { nickname: 'STP' };
}

export function saveProfile(profile: Profile): void {
  write(PROFILE_KEY, profile);
}

/**
 * 单次同步写入删除条目与 ID 标记；不批量覆盖历史记录。
 * 以后读取或重存某条记录时过滤已删引用，旧 PNG 不受影响。
 */
export function permanentlyDeleteGear(id: string): boolean {
  if (!id) return false;
  const stored = read<StoredGearLibrary>(GEAR_KEY);
  const source = stored ?? read<unknown>(GEAR_KEY_V1);
  if (source === null) return false;
  const { store } = migrateGearStore(source);
  const deletedIds = deletedGearIds();
  if (deletedIds.includes(id) || !store.items.some((item) => item.id === id)) return false;
  const deleted = new Set([...deletedIds, id]);
  return saveGearLibrary(
    store.items.filter((item) => !deleted.has(item.id)),
    [...deleted],
  );
}

/** 清理由旧版本生成的示例，不删除真实跑步或用户自己录入的装备。 */
export function clearDemoData(date: string): void {
  if (getDayEntry(date).run?.isDemo) clearDayEntry(date);
  const library = getGearLibrary();
  const sampleIds = library
    .filter((item) => DEMO_GEAR_ID_SET.includes(item.id))
    .map((item) => item.id);
  if (sampleIds.length === 0) return;
  saveGearLibrary(
    library.filter((item) => !sampleIds.includes(item.id)),
    [...deletedGearIds(), ...sampleIds],
  );
}
