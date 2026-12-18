import { initialLocale, localeUi, t, translateNotice, type LocaleUi } from '../../i18n/index';
import type { GearCategory, GearItem } from '../../models/index';
import {
  GEAR_CATEGORY_ACCENT,
  GEAR_CATEGORY_LABELS,
  GEAR_CATEGORY_ORDER,
} from '../../services/gear-schema';
import { brandInitial, brandLogoPath, findBrand } from '../../data/brands';
import {
  addGear,
  getDayEntry,
  getGearLibrary,
  saveDayEntry,
  getPosterGearIds,
  MAX_POSTER_GEAR,
} from '../../services/storage';
import { calculatePace, formatDistance, formatDurationClock, formatPace } from '../../utils/format';
import { todayKey } from '../../utils/date';

type InputEvent = WechatMiniprogram.CustomEvent<{ value: string }>;
type TapEvent = WechatMiniprogram.BaseEvent;

interface GearView extends GearItem {
  categoryLabel: string;
  selected: boolean;
  logo: string;
  initial: string;
}

interface GearGroup {
  category: GearCategory;
  label: string;
  items: GearView[];
}

interface CategoryOption {
  value: GearCategory;
  label: string;
}

interface GearData extends LocaleUi {
  dateKey: string;
  runSummary: { distance: string; duration: string; pace: string } | null;
  selected: GearView[];
  groups: GearGroup[];
  selectedCount: number;
  savedCount: number;
  maxGear: number;
  showAddForm: boolean;
  newName: string;
  newBrand: string;
  newCategory: GearCategory;
  categories: CategoryOption[];
  addError: string;
  creating: boolean;
  draftIds: string[];
  dockStacked: boolean;
  dockFont: number;
  dockPadding: number;
}

const MAX_GEAR = MAX_POSTER_GEAR;

function toView(item: GearItem, selectedIds: string[]): GearView {
  return {
    ...item,
    categoryLabel: GEAR_CATEGORY_LABELS[item.category],
    selected: selectedIds.includes(item.id),
    logo: brandLogoPath(item),
    initial: brandInitial(item.brand),
  };
}

Page({
  data: {
    ...initialLocale,
    dateKey: '',
    runSummary: null,
    selected: [],
    groups: [],
    selectedCount: 0,
    savedCount: 0,
    maxGear: MAX_GEAR,
    showAddForm: false,
    newName: '',
    newBrand: '',
    newCategory: 'shoes',
    categories: GEAR_CATEGORY_ORDER.map((value) => ({
      value,
      label: GEAR_CATEGORY_LABELS[value],
    })),
    addError: '',
    creating: false,
    draftIds: [],
    dockStacked: false,
    dockFont: 15,
    dockPadding: 80,
  } as GearData,

  onLoad(options: Record<string, string | undefined>) {
    const dateKey = options.date || todayKey();
    this.setData({
      dateKey,
      creating: options.flow === 'create' && options.from !== 'poster',
      draftIds: getPosterGearIds(getDayEntry(dateKey)),
    });
    this.refresh();
  },

  onShow() {
    const ui = localeUi();
    const previous = this.data.locale;
    if (ui.locale !== previous) {
      this.setData({
        ...ui,
        addError: translateNotice(this.data.addError, previous, ui.locale),
      });
    }
    wx.setNavigationBarTitle?.({ title: ui.m.chooseGear });
    this.syncDockLayout();
    if (this.data.dateKey) {
      this.refresh();
    }
  },

  onResize() {
    this.syncDockLayout();
  },

  syncDockLayout() {
    const app = wx.getAppBaseInfo?.();
    const size = app?.fontSizeSetting;
    const scale = size && size >= 12 ? size / 16 : app?.fontSizeScaleFactor || 1;
    const dockFont = Math.round(15 * Math.max(1, Math.min(scale, 1.9)));
    const width = wx.getWindowInfo?.().windowWidth || 375;
    const dockStacked = width < 296 || dockFont >= 19;
    const rowHeight = Math.max(52, Math.ceil(dockFont * 1.2) + 20);
    const dockPadding = (dockStacked ? rowHeight * 2 + 8 : rowHeight) + 28;
    this.setData({ dockStacked, dockFont, dockPadding });
  },

  refresh() {
    const entry = getDayEntry(this.data.dateKey);
    const run = entry.run;
    // 全库用于解析已选（含已归档），分组只用未归档的
    const library = getGearLibrary();
    const active = library.filter(
      (item) =>
        !item.archived || entry.gearIds.includes(item.id) || this.data.draftIds.includes(item.id),
    );
    const selectedIds = this.data.draftIds;
    const selected = selectedIds
      .map((id) => library.find((item) => item.id === id))
      .filter((item): item is GearItem => Boolean(item))
      .map((item) => toView(item, selectedIds));
    const groups = GEAR_CATEGORY_ORDER.map((category) => {
      const items = active
        .filter((item) => item.category === category)
        .map((item) => toView(item, selectedIds));
      return {
        category,
        label: GEAR_CATEGORY_LABELS[category],
        items,
      };
    }).filter((group) => group.items.length > 0);

    this.setData({
      selected,
      groups,
      runSummary: run
        ? {
            distance: formatDistance(run.distanceKm),
            duration: formatDurationClock(run.durationSec),
            pace: formatPace(calculatePace(run.distanceKm, run.durationSec)),
          }
        : null,
      selectedCount: selected.length,
      savedCount: getPosterGearIds(entry).length,
    });
  },

  stageSelection(ids: string[]) {
    this.setData({ draftIds: ids });
    this.refresh();
  },

  toggleGear(event: TapEvent) {
    const id = String(event.currentTarget.dataset.id || '');
    if (!id) {
      return;
    }
    const current = this.data.selected.map((item) => item.id);
    if (current.includes(id)) {
      this.stageSelection(current.filter((itemId) => itemId !== id));
      return;
    }
    if (current.length >= MAX_GEAR) {
      wx.showToast({ title: t('gearLimit', { count: MAX_GEAR }), icon: 'none' });
      return;
    }
    this.stageSelection([...current, id]);
  },

  removeGear(event: TapEvent) {
    const id = String(event.currentTarget.dataset.id || '');
    this.stageSelection(this.data.selected.filter((item) => item.id !== id).map((item) => item.id));
  },

  moveGear(event: TapEvent) {
    const index = Number(event.currentTarget.dataset.index);
    const direction = String(event.currentTarget.dataset.dir || '');
    const ids = this.data.selected.map((item) => item.id);
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= ids.length ||
      !['up', 'down'].includes(direction)
    )
      return;
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= ids.length) {
      return;
    }
    const next = [...ids];
    [next[index], next[target]] = [next[target], next[index]];
    this.stageSelection(next);
  },

  toggleAddForm() {
    this.setData({
      showAddForm: !this.data.showAddForm,
      newName: '',
      newBrand: '',
      newCategory: 'shoes',
      addError: '',
    });
  },

  onNameInput(event: InputEvent) {
    this.setData({ newName: event.detail.value, addError: '' });
  },

  onBrandChange(event: InputEvent) {
    this.setData({ newBrand: event.detail.value });
  },

  onCategoryTap(event: TapEvent) {
    const value = event.currentTarget.dataset.value as GearCategory;
    if (GEAR_CATEGORY_ORDER.includes(value)) this.setData({ newCategory: value });
  },

  submitAdd() {
    const name = this.data.newName.trim();
    if (!name) {
      this.setData({ addError: t('gearNameError') });
      return;
    }
    const brand = this.data.newBrand.trim() || '自有装备';
    const item = addGear({
      name,
      brand,
      brandId: findBrand(brand)?.id,
      category: this.data.newCategory,
      accent: GEAR_CATEGORY_ACCENT[this.data.newCategory],
    });

    if (!getGearLibrary().some((saved) => saved.id === item.id)) {
      this.setData({ addError: t('gearSaveError') });
      return;
    }
    const ids = this.data.selected.map((entry) => entry.id);
    const autoSelected = ids.length < MAX_GEAR;
    if (autoSelected) {
      ids.push(item.id);
    }
    this.setData({
      draftIds: ids,
      showAddForm: false,
      newName: '',
      newBrand: '',
      newCategory: 'shoes',
      addError: '',
    });
    this.refresh();
    wx.showToast({
      title: autoSelected ? t('gearDraftAdded') : t('gearAddedLimit', { count: MAX_GEAR }),
      icon: 'none',
    });
  },

  openManage() {
    wx.navigateTo({ url: '/pages/gear-manage/gear-manage' });
  },

  skipGear() {
    if (!this.data.creating) return;
    // 跳过是放弃本页草稿；已有记录替换 FIT 后也不清空之前的海报装备。
    this.finishGear('keep');
  },

  cancel() {
    wx.navigateBack();
  },

  hideGear() {
    if (!this.data.creating) this.finishGear('hide');
  },

  goNext() {
    this.finishGear('show');
  },

  finishGear(visibility: 'keep' | 'show' | 'hide') {
    const date = this.data.dateKey;
    const entry = getDayEntry(date);
    if (!entry.run) {
      wx.showToast({ title: t('logRunFirst'), icon: 'none' });
      if (this.data.creating) {
        setTimeout(() => {
          wx.redirectTo({ url: `/pages/run-edit/run-edit?date=${date}&flow=create` });
        }, 400);
      }
      return;
    }
    // Visibility and the chosen items are independent. Hiding must not replace
    // remembered selections with the current draft, even if the draft is empty.
    const next =
      visibility === 'hide'
        ? { ...entry, hidePosterGear: true }
        : visibility === 'keep'
          ? { ...entry, posterGearIds: getPosterGearIds(entry) }
          : {
              ...entry,
              posterGearIds: this.data.selected.map((item) => item.id),
              hidePosterGear: false,
            };
    if (!saveDayEntry(date, next)) return;
    if (visibility === 'keep') this.stageSelection(getPosterGearIds(entry));
    if (!this.data.creating) {
      wx.navigateBack();
      return;
    }
    wx.navigateTo({ url: `/pages/poster/poster?date=${date}&flow=create` });
  },
});
