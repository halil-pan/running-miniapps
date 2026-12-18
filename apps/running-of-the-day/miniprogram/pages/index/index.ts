import { clearDemoData, getDayEntry, listDayDates } from '../../services/storage';
import { formatDateCn, todayKey, weekdayCn } from '../../utils/date';
import { calculatePace, formatDistance, formatDurationClock, formatPace } from '../../utils/format';

import type { TrackShape } from '../../models/index';
import { navGeometry } from '../../utils/nav-geometry';

Page({
  data: {
    dateKey: '',
    currentToday: '',
    route: null as TrackShape | null,
    showFitGuide: false,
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
    this.setData({
      dateKey,
      dateCn: formatDateCn(dateKey) + ' ' + weekdayCn(dateKey),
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

  openGearManage() {
    wx.navigateTo({ url: '/pages/gear-manage/gear-manage' });
  },

  clearDemo() {
    wx.showModal({
      title: '清空示例数据？',
      content: '会移除示例跑步和示例装备。你添加的装备会保留。',
      success: ({ confirm }) => {
        if (!confirm) return;
        clearDemoData(this.data.dateKey);
        this.onShow();
      },
    });
  },
});
