import { initialLocale, localeUi, t, translateNotice, type LocaleUi } from '../../i18n/index';
import type { GearCategory, GearItem } from '../../models/index';
import { brandInitial, brandLogoPath, findBrand } from '../../data/brands';
import {
  GEAR_CATEGORY_ACCENT,
  GEAR_CATEGORY_LABELS,
  GEAR_CATEGORY_ORDER,
} from '../../services/gear-schema';
import {
  addGear,
  archiveGear,
  getGearLibrary,
  permanentlyDeleteGear,
  restoreGear,
  updateGear,
} from '../../services/storage';

type InputEvent = WechatMiniprogram.CustomEvent<{ value: string }>;
type TapEvent = WechatMiniprogram.BaseEvent;

interface GearRow extends GearItem {
  categoryLabel: string;
  logo: string;
  initial: string;
  archived: boolean;
}

interface GearGroup {
  category: GearCategory;
  label: string;
  count: number;
  items: GearRow[];
}

interface FormState {
  mode: 'add' | 'edit';
  id: string;
  name: string;
  brand: string;
  category: GearCategory;
}

interface CategoryOption {
  value: GearCategory;
  label: string;
}

interface ManageData extends LocaleUi {
  groups: GearGroup[];
  archivedItems: GearRow[];
  archivedCount: number;
  showArchived: boolean;
  showForm: boolean;
  total: number;
  form: FormState;

  formError: string;
  categories: CategoryOption[];
}

const EMPTY_FORM: FormState = {
  mode: 'add',
  id: '',
  name: '',
  brand: '',
  category: 'shoes',
};

function toRow(item: GearItem): GearRow {
  return {
    ...item,
    categoryLabel: GEAR_CATEGORY_LABELS[item.category],
    logo: brandLogoPath(item),
    initial: brandInitial(item.brand),
    archived: Boolean(item.archived),
  };
}

Page({
  data: {
    ...initialLocale,
    groups: [],
    archivedItems: [],
    archivedCount: 0,
    showArchived: false,
    showForm: false,
    total: 0,
    form: { ...EMPTY_FORM },

    formError: '',
    categories: GEAR_CATEGORY_ORDER.map((value) => ({
      value,
      label: GEAR_CATEGORY_LABELS[value],
    })),
  } as ManageData,

  onShow() {
    const ui = localeUi();
    const previous = this.data.locale;
    if (ui.locale !== previous) {
      this.setData({
        ...ui,
        formError: translateNotice(this.data.formError, previous, ui.locale),
      });
    }
    wx.setNavigationBarTitle?.({ title: ui.m.gearManagement });
    this.refresh();
  },

  refresh() {
    const library = getGearLibrary();
    const active = library.filter((item) => !item.archived);
    const archived = library.filter((item) => item.archived).map(toRow);
    const groups = GEAR_CATEGORY_ORDER.map((category) => {
      const items = active.filter((item) => item.category === category).map(toRow);
      return {
        category,
        label: GEAR_CATEGORY_LABELS[category],
        count: items.length,
        items,
      };
    }).filter((group) => group.items.length > 0);

    this.setData({
      groups,
      archivedItems: archived,
      archivedCount: archived.length,
      total: active.length,
    });
  },

  openAdd() {
    this.setData({
      showForm: true,
      form: { ...EMPTY_FORM },

      formError: '',
    });
  },

  openMore(event: TapEvent) {
    const actions = event.currentTarget.dataset.archived
      ? [{ label: t('deletePrefix'), run: () => this.confirmDelete(event) }]
      : [
          { label: t('editPrefix'), run: () => this.openEdit(event) },
          { label: t('archivePrefix'), run: () => this.confirmArchive(event) },
          { label: t('deletePrefix'), run: () => this.confirmDelete(event) },
        ];
    wx.showActionSheet({
      itemList: actions.map((action) => action.label),
      success: ({ tapIndex }) => actions[tapIndex]?.run(),
    });
  },

  openEdit(event: TapEvent) {
    const id = String(event.currentTarget.dataset.id || '');
    const item = getGearLibrary().find((entry) => entry.id === id);
    if (!item) {
      return;
    }
    this.setData({
      showForm: true,
      form: {
        mode: 'edit',
        id: item.id,
        name: item.name,
        brand: item.brand,
        category: item.category,
      },

      formError: '',
    });
  },

  closeForm() {
    this.setData({
      showForm: false,
      form: { ...EMPTY_FORM },

      formError: '',
    });
  },

  onNameInput(event: InputEvent) {
    this.setData({ 'form.name': event.detail.value, formError: '' });
  },

  onBrandChange(event: InputEvent) {
    this.setData({ 'form.brand': event.detail.value });
  },

  onCategoryTap(event: TapEvent) {
    const value = event.currentTarget.dataset.value as GearCategory;
    if (GEAR_CATEGORY_ORDER.includes(value)) this.setData({ 'form.category': value });
  },

  submitForm() {
    const name = this.data.form.name.trim();
    if (!name) {
      this.setData({ formError: t('nameExampleError') });
      return;
    }
    const brand = this.data.form.brand.trim() || '自有装备';
    const brandId = findBrand(brand)?.id;
    const category = this.data.form.category;

    if (this.data.form.mode === 'edit' && this.data.form.id) {
      const saved = updateGear(this.data.form.id, {
        name,
        brand,
        brandId: brandId ?? '',
        category,
        accent: GEAR_CATEGORY_ACCENT[category],
      });
      if (!saved) {
        this.setData({ formError: t('gearUpdateError') });
        return;
      }
      wx.showToast({ title: t('saved'), icon: 'none' });
    } else {
      const saved = addGear({
        name,
        brand,
        brandId,
        category,
        accent: GEAR_CATEGORY_ACCENT[category],
      });
      if (!getGearLibrary().some((item) => item.id === saved.id)) {
        this.setData({ formError: t('gearSaveError') });
        return;
      }
      wx.showToast({ title: t('addedGear'), icon: 'none' });
    }

    this.closeForm();
    this.refresh();
  },

  /** 归档后仍可从历史记录重新导出。 */
  confirmArchive(event: TapEvent) {
    const id = String(event.currentTarget.dataset.id || '');
    const item = getGearLibrary().find((entry) => entry.id === id);
    if (!item) {
      return;
    }
    wx.showModal({
      title: t('archiveTitle'),
      content: t('archiveBody', { item: item.brand + ' ' + item.name }),
      confirmText: t('archiveButton'),
      confirmColor: '#C2410C',
      success: (res) => {
        if (!res.confirm) {
          return;
        }
        archiveGear(id);
        this.refresh();
        wx.showToast({ title: t('archived'), icon: 'none' });
      },
    });
  },

  confirmDelete(event: TapEvent) {
    const id = String(event.currentTarget.dataset.id || '');
    const item = getGearLibrary().find((entry) => entry.id === id);
    if (!item) return;
    wx.showModal({
      title: t('deleteTitle'),
      content: t('deleteBody', { item: item.brand + ' ' + item.name }),
      confirmText: t('deleteButton'),
      confirmColor: '#C2410C',
      success: ({ confirm }) => {
        if (!confirm || !permanentlyDeleteGear(id)) return;
        if (this.data.form.id === id) this.closeForm();
        this.refresh();
        wx.showToast({ title: t('deletedGear'), icon: 'none' });
      },
    });
  },

  restoreItem(event: TapEvent) {
    const id = String(event.currentTarget.dataset.id || '');
    restoreGear(id);
    this.refresh();
  },

  toggleArchived() {
    this.setData({ showArchived: !this.data.showArchived });
  },

  goSelect() {
    wx.navigateTo({ url: '/pages/gear/gear' });
  },
});
