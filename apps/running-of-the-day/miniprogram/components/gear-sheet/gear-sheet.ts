import { initialLocale, localeUi } from '../../i18n/index';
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
  options: { styleIsolation: 'apply-shared' },
  data: { ...initialLocale },
  properties: {
    title: { type: String, value: '' },
    submitLabel: { type: String, value: '' },
    error: { type: String, value: '' },
    compact: { type: Boolean, value: false },
  },
  methods: {
    close() {
      this.triggerEvent('close');
    },
    submit() {
      this.triggerEvent('submit');
    },
    stopBackdropScroll() {},
  },
});
