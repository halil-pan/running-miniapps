import { initialLocale, localeUi } from '../../i18n/index';
import { BRANDS, brandInitial, brandLogoPath, findBrand, searchBrands } from '../../data/brands';
import type { BrandEntry } from '../../models/index';

const recommendedIds = ['nike', 'adidas', 'saucony', 'asics', 'bmai', 'macondo', 'coros', 'garmin'];
const recommended = recommendedIds.flatMap((id) => BRANDS.filter((brand) => brand.id === id));

function toOption(entry: BrandEntry) {
  return {
    id: entry.id,
    name: entry.name,
    alias: entry.aliases.find((alias) => /[\u3400-\u9fff]/.test(alias)) || '',
    initial: brandInitial(entry.name),
    logo: brandLogoPath({ brand: entry.name, brandId: entry.id }),
  };
}

Component({
  pageLifetimes: {
    show() {
      const ui = localeUi();
      if (ui.locale !== this.data.locale) this.setData(ui);
    },
  },
  lifetimes: {
    attached() {
      this.setData(localeUi());
    },
  },
  properties: { value: String },
  data: {
    ...initialLocale,
    open: false,
    all: false,
    query: '',
    custom: '',
    options: recommended.map(toOption),
    activeId: '',
    selectedLogo: '',
    selectedInitial: '',
    scrollTop: 0,
    brandCount: BRANDS.length,
  },
  observers: {
    value(value: string) {
      const entry = findBrand(value);
      this.setData({
        activeId: entry?.id ?? '',
        selectedLogo: brandLogoPath({ brand: value }),
        selectedInitial: brandInitial(value),
      });
    },
  },
  methods: {
    toggle() {
      if (this.data.open) {
        this.setData({ open: false });
        return;
      }
      this.setData({
        open: true,
        all: false,
        query: '',
        custom: '',
        options: recommended.map(toOption),
        scrollTop: 0,
      });
    },
    onQuery(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
      this.updateOptions(event.detail.value, this.data.all);
    },
    showAll() {
      this.updateOptions('', true);
    },
    updateOptions(query: string, all: boolean) {
      const value = query.trim();
      const entries = value || all ? searchBrands(value) : recommended;
      this.setData({
        query,
        all,
        custom: value && !findBrand(value) ? value : '',
        options: entries.map(toOption),
        scrollTop: 0,
      });
    },
    pick(event: WechatMiniprogram.BaseEvent) {
      this.select(String(event.currentTarget.dataset.name || ''));
    },
    clear() {
      this.select('');
    },
    select(value: string) {
      this.setData({ open: false });
      this.triggerEvent('change', { value });
      wx.hideKeyboard();
    },
  },
});
