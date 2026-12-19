import companion from '../../companion';
import { initialLocale, localeUi, dateUi, t } from '../../i18n/index';
import { clearDemoData, getDayEntry, listDayDates } from '../../services/storage';
import { todayKey } from '../../utils/date';
import { calculatePace, formatDistance, formatDurationClock, formatPace } from '../../utils/format';

import type { TrackShape } from '../../models/index';
import { navGeometry } from '../../utils/nav-geometry';

Page({
  data: {
    ...initialLocale,
    dateKey: '',
    currentToday: '',
    route: null as TrackShape | null,
    showFitGuide: false,
    canOpenPace: Boolean(companion.appId),
    openingPace: false,
    topBar: navGeometry(375, 20),
    dateCn: '',
    hasRun: false,
    hasDemo: false,
    distance: '',
    duration: '',
    pace: '',
    dates: [] as string[],
  },

  onShow() {
    wx.showShareMenu?.({ menus: ['shareAppMessage'] });
    const ui = localeUi();
    if (ui.locale !== this.data.locale) this.setData(ui);
    this.measureHeader();
    const today = todayKey();
    const dates = listDayDates()
      .filter((date) => date !== today && getDayEntry(date).run)
      .reverse();
    const selected = this.data.dateKey;
    const displayDate =
      dates.includes(selected) && selected !== this.data.currentToday ? selected : today;
    this.setData({ dates: [today, ...dates], currentToday: today });
    this.loadDay(displayDate);
  },

  onShareAppMessage() {
    return {
      title: this.data.m.homeShareTitle,
      path: '/pages/index/index',
      // Never use WeChat's default screenshot of the local run log.
      imageUrl: '/assets/ui/home-share.png',
    };
  },

  onResize() {
    this.measureHeader();
  },

  measureHeader() {
    const window = wx.getWindowInfo?.();
    if (window)
      this.setData({
        topBar: navGeometry(
          window.windowWidth,
          window.statusBarHeight ?? 0,
          wx.getMenuButtonBoundingClientRect?.(),
        ),
      });
  },

  loadDay(dateKey: string) {
    const { run } = getDayEntry(dateKey);
    const { dateLabel, weekday } = dateUi(dateKey, this.data.locale);
    this.setData({
      dateKey,
      dateCn: dateLabel + ' ' + weekday,
      route: run?.track ?? null,
      hasRun: Boolean(run),
      hasDemo: Boolean(run?.isDemo),
      distance: run ? formatDistance(run.distanceKm) : '',
      duration: run ? formatDurationClock(run.durationSec) : '',
      pace: run ? formatPace(calculatePace(run.distanceKm, run.durationSec)) : '',
    });
  },

  selectDay(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const date = this.data.dates[Number(event.detail.value)];
    if (date) this.loadDay(date);
  },

  openFitGuide() {
    this.setData({ showFitGuide: true });
  },

  closeFitGuide() {
    this.setData({ showFitGuide: false });
  },

  importFit() {
    this.closeFitGuide();
    wx.navigateTo({
      url: `/pages/run-edit/run-edit?date=${this.data.dateKey}&mode=import&flow=${this.data.hasRun ? 'edit' : 'create'}`,
    });
  },

  openEdit() {
    wx.navigateTo({
      url: `/pages/run-edit/run-edit?date=${this.data.dateKey}&mode=manual&flow=${this.data.hasRun ? 'edit' : 'create'}`,
    });
  },

  openPoster() {
    wx.navigateTo({ url: `/pages/poster/poster?date=${this.data.dateKey}` });
  },

  openPace() {
    if (!this.data.canOpenPace || this.data.openingPace) return;
    const title = this.data.m.openPaceError;
    if (!wx.navigateToMiniProgram) {
      wx.showToast({ title, icon: 'none' });
      return;
    }
    this.setData({ openingPace: true });
    wx.navigateToMiniProgram({
      appId: companion.appId,
      path: 'pages/index/index',
      envVersion:
        wx.getAccountInfoSync?.().miniProgram.envVersion === 'trial' ? 'trial' : 'release',
      fail: ({ errMsg }) => {
        if (!/\bcancel\b/i.test(errMsg ?? '')) wx.showToast({ title, icon: 'none' });
      },
      complete: () => this.setData({ openingPace: false }),
    });
  },

  openGearManage() {
    wx.navigateTo({ url: '/pages/gear-manage/gear-manage' });
  },

  clearDemo() {
    wx.showModal({
      title: t('clearDemoTitle'),
      content: t('clearDemoBody'),
      success: ({ confirm }) => {
        if (!confirm) return;
        clearDemoData(this.data.dateKey);
        this.onShow();
      },
    });
  },
});
