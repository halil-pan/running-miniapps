const { getLocale } = require('../../i18n/index');

function localeUi() {
  const locale = getLocale(wx);
  const m = locale === 'en'
    ? { navigation: 'Navigation', back: 'Back', home: 'Home' }
    : { navigation: '导航', back: '返回上一页', home: '返回主页' };
  return { locale, m };
}

function navGeometry(width, statusBarHeight, capsule) {
  const valid =
    capsule &&
    capsule.width >= 60 &&
    capsule.width <= 160 &&
    capsule.height >= 24 &&
    capsule.height <= 48 &&
    capsule.top >= statusBarHeight &&
    capsule.top < statusBarHeight + 32 &&
    capsule.right >= capsule.width &&
    capsule.right <= width;
  const size = valid
    ? capsule
    : { width: 86, height: 32, top: statusBarHeight + 6, right: width - 8 };
  const edge = width - size.right;
  return {
    width: size.width,
    height: size.height,
    top: size.top,
    edge,
    barHeight: size.top + size.height + Math.max(4, size.top - statusBarHeight),
    titleInset: edge + size.width + 8,
  };
}

const HOME_ROUTE = 'pages/index/index';

function homeDelta(routes) {
  const index = routes.lastIndexOf(HOME_ROUTE);
  return index >= 0 ? routes.length - index - 1 : 0;
}

Component({
  properties: { title: { type: String, value: '' } },
  data: { m: {}, bounds: navGeometry(375, 20), canGoBack: false },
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
