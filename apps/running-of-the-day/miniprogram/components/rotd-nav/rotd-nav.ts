import { initialLocale, localeUi } from '../../i18n/index';
import { HOME_ROUTE, homeDelta, navGeometry } from '../../utils/nav-geometry';

Component({
  properties: { title: { type: String, value: '' } },
  data: { ...initialLocale, bounds: navGeometry(375, 20), canGoBack: false },
  lifetimes: {
    attached() {
      this.setData(localeUi());
      this.measure();
    },
    ready() {
      this.measure();
    },
  },
  pageLifetimes: {
    show() {
      const ui = localeUi();
      if (ui.locale !== this.data.locale) this.setData(ui);
      this.measure();
      wx.hideHomeButton?.({ fail() {} });
    },
    resize() {
      this.measure();
    },
  },
  methods: {
    measure() {
      const info = wx.getWindowInfo?.() ?? wx.getSystemInfoSync();
      this.setData({
        bounds: navGeometry(
          info.windowWidth,
          info.statusBarHeight ?? 0,
          wx.getMenuButtonBoundingClientRect?.(),
        ),
        canGoBack: getCurrentPages().length > 1,
      });
    },
    goBack() {
      if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
    },
    goHome() {
      const delta = homeDelta(getCurrentPages().map((page) => page.route));
      const relaunch = () => wx.reLaunch({ url: '/' + HOME_ROUTE });
      if (delta > 0) wx.navigateBack({ delta, fail: relaunch });
      else relaunch();
    },
  },
});
