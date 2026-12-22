import type { MessageKey } from '../../i18n/messages';
import {
  initialLocale,
  localeUi,
  currentLocale,
  dateUi,
  t,
  translateNotice,
  type LocaleUi,
} from '../../i18n/index';
import type { RunFeeling, RunMetrics, RunRecord, TrackShape } from '../../models/index';
import { getDayEntry, saveRun } from '../../services/storage';
import {
  FIT_MAX_BYTES,
  appendTrackMissing,
  summarizeFit,
  type FitImportSummary,
} from '../../services/fit-import';
import { showFitGuide } from '../../utils/fit-guide';
import { FitError, parseFit, type FitErrorCode } from '../../services/fit-reader';
import { buildTrackShape } from '../../services/track';
import { todayKey } from '../../utils/date';
import {
  calculatePace,
  formatDurationClock,
  formatPace,
  parsePositiveNumber,
} from '../../utils/format';

type InputEvent = WechatMiniprogram.CustomEvent<{ value: string }>;
type TapEvent = WechatMiniprogram.BaseEvent;

interface FeelingOption {
  value: RunFeeling;
}

interface FitCell {
  label: string;
  value: string;
}

interface FitResult extends FitImportSummary {
  track: TrackShape | null;
}

interface EditData extends LocaleUi {
  dateKey: string;
  dateLabel: string;
  weekday: string;
  distanceInput: string;
  minutesInput: string;
  secondsInput: string;
  startedAt: string;
  routeName: string;
  feeling: RunFeeling | null;
  temperatureInput: string;
  fromPoster: boolean;
  creating: boolean;
  showFit: boolean;
  showMore: boolean;
  largeActions: boolean;
  editingDate: string;
  saving: boolean;
  note: string;
  paceLabel: string;
  isDemo: boolean;
  feelings: FeelingOption[];
  fitBusy: boolean;
  fitError: string;
  fitFileName: string;
  fitCells: FitCell[];
  fitMissing: string;
  fitSummary: FitResult | null;
  track: TrackShape | null;
  metrics: RunMetrics | null;
  trackLabel: string;
  errors: {
    distance: string;
    duration: string;
    temperature: string;
  };
}

const FEELINGS: FeelingOption[] = [1, 2, 3, 4, 5].map((value) => ({
  value: value as RunFeeling,
}));

function totalDuration(minutes: string, seconds: string): number {
  return parsePositiveNumber(minutes) * 60 + parsePositiveNumber(seconds);
}

function computePaceLabel(distance: string, minutes: string, seconds: string): string {
  const km = parsePositiveNumber(distance.replace(',', '.'));
  return formatPace(calculatePace(km, totalDuration(minutes, seconds)));
}

function fitView(summary: FitResult, locale = currentLocale()) {
  const { m } = localeUi(locale);
  const cells: FitCell[] = [
    { label: m.activityDate, value: summary.dateKey ?? m.keepDate },
    {
      label: m.distance,
      value: summary.distanceKm === null ? '—' : `${summary.distanceKm.toFixed(2)} km`,
    },
    {
      label: m.duration,
      value: summary.durationSec === null ? '—' : formatDurationClock(summary.durationSec),
    },
    { label: m.pace, value: formatPace(summary.paceSecPerKm ?? 0) },
    {
      label: m.heartRate,
      value: summary.avgHeartRate === null ? m.notRecorded : `${summary.avgHeartRate} bpm`,
    },
    {
      label: m.ascent,
      value: summary.totalAscentMeters === null ? m.notRecorded : `${summary.totalAscentMeters} m`,
    },
    {
      label: m.route,
      value: summary.track ? `${summary.track.points.length}${m.fitPointSuffix}` : m.noTrack,
    },
  ];
  const missing = appendTrackMissing(
    summary.missingFields.filter((field) => field !== '开始时间'),
    summary.track,
  ).map(
    (field) =>
      ({ 运动日期: m.activityDate, 距离: m.distance, 时长: m.duration, 轨迹: m.route })[field] ??
      field,
  );
  return {
    fitCells: cells,
    fitMissing: missing.length
      ? t('missingFitData', { fields: missing.join(locale === 'en' ? ', ' : '、') }, locale)
      : '',
  };
}

Page({
  data: {
    ...initialLocale,
    dateKey: '',
    dateLabel: '',
    weekday: '',
    distanceInput: '',
    minutesInput: '',
    secondsInput: '',
    startedAt: '06:30',
    routeName: '',
    feeling: null,
    temperatureInput: '',
    fromPoster: false,
    creating: true,
    showFit: false,
    showMore: false,
    largeActions: false,
    editingDate: '',
    saving: false,
    note: '',
    paceLabel: '--\'--"',
    isDemo: false,
    feelings: FEELINGS,
    fitBusy: false,
    fitError: '',
    fitFileName: '',
    fitCells: [],
    fitMissing: '',
    fitSummary: null,
    track: null,
    metrics: null,
    trackLabel: '',
    errors: {
      distance: '',
      duration: '',
      temperature: '',
    },
  } as EditData,

  onLoad(options: Record<string, string | undefined>) {
    const dateKey = options.date || todayKey();
    const entry = getDayEntry(dateKey);
    const fromPoster = options.from === 'poster';
    const creating =
      !fromPoster && options.flow !== 'edit' && (options.flow === 'create' || !entry.run);
    const run = options.mode === 'import' ? null : entry.run;
    const minutes = run ? Math.floor(run.durationSec / 60) : 0;
    const seconds = run ? run.durationSec % 60 : 0;
    const track = run?.track ?? null;
    const appInfo = wx.getAppBaseInfo?.();
    const size = appInfo?.fontSizeSetting;
    const scale = size && size >= 12 ? size / 16 : appInfo?.fontSizeScaleFactor || 1;

    this.setData({
      dateKey,
      ...dateUi(dateKey),
      distanceInput: run ? String(run.distanceKm) : '',
      minutesInput: run ? String(minutes) : '',
      secondsInput: run ? String(seconds) : '',
      startedAt: run?.startedAt || '06:30',
      routeName: run?.routeName || '',
      feeling: run?.feeling ?? null,
      temperatureInput: run?.temperatureC == null ? '' : String(run.temperatureC),
      fromPoster,
      creating,
      showFit: !fromPoster && options.mode === 'import',
      showMore: Boolean(run?.feeling || run?.temperatureC != null),
      largeActions: scale >= 1.18,
      editingDate: run ? dateKey : '',
      note: run?.note || '',
      paceLabel: run ? formatPace(calculatePace(run.distanceKm, run.durationSec)) : '--\'--"',
      isDemo: Boolean(run?.isDemo),
      track,
      metrics: run?.metrics ?? null,
      trackLabel: track ? t('realTrack', { count: track.points.length }) : '',
    });
    if (options.mode === 'import') this.importFit();
  },

  onShow() {
    const ui = localeUi();
    if (ui.locale !== this.data.locale) {
      const { dateKey, track, fitSummary, locale: previous, errors, fitError } = this.data;
      this.setData({
        ...ui,
        errors: {
          distance: translateNotice(errors.distance, previous, ui.locale),
          duration: translateNotice(errors.duration, previous, ui.locale),
          temperature: translateNotice(errors.temperature, previous, ui.locale),
        },
        fitError: translateNotice(fitError, previous, ui.locale),
        ...(dateKey ? dateUi(dateKey, ui.locale) : {}),
        ...(track ? { trackLabel: t('realTrack', { count: track.points.length }, ui.locale) } : {}),
        ...(fitSummary ? fitView(fitSummary, ui.locale) : {}),
      });
    }
    wx.setNavigationBarTitle?.({ title: ui.m.runRecord });
  },

  onDistanceInput(event: InputEvent) {
    const distanceInput = event.detail.value;
    this.setData({
      distanceInput,
      paceLabel: computePaceLabel(distanceInput, this.data.minutesInput, this.data.secondsInput),
      'errors.distance': '',
    });
  },

  onMinutesInput(event: InputEvent) {
    const minutesInput = event.detail.value;
    this.setData({
      minutesInput,
      paceLabel: computePaceLabel(this.data.distanceInput, minutesInput, this.data.secondsInput),
      'errors.duration': '',
    });
  },

  onSecondsInput(event: InputEvent) {
    const secondsInput = event.detail.value;
    this.setData({
      secondsInput,
      paceLabel: computePaceLabel(this.data.distanceInput, this.data.minutesInput, secondsInput),
      'errors.duration': '',
    });
  },

  onDateChange(event: InputEvent) {
    const dateKey = event.detail.value;
    this.setData({ dateKey, ...dateUi(dateKey) });
  },

  onTemperatureInput(event: InputEvent) {
    if (!this.data.showMore) return;
    this.setData({ temperatureInput: event.detail.value, 'errors.temperature': '' });
  },

  onFeelingTap(event: TapEvent) {
    if (!this.data.showMore) return;
    const value = Number(event.currentTarget.dataset.value) as RunFeeling;
    if (value >= 1 && value <= 5) {
      this.setData({ feeling: value === this.data.feeling ? null : value });
    }
  },

  openFitGuide() {
    if (this.data.showFit) showFitGuide();
  },

  toggleFit() {
    if (this.data.fitBusy) return;
    this.setData({ showFit: !this.data.showFit });
  },

  toggleMore() {
    if (!this.data.errors.temperature) this.setData({ showMore: !this.data.showMore });
  },

  /** 入口：wx.chooseMessageFile（type: 'file'，extension: ['fit']） */
  importFit() {
    if (this.data.showFit) void this.parseFitFile();
  },

  async parseFitFile() {
    if (this.data.fitBusy) {
      return;
    }
    this.setData({ showFit: true, fitBusy: true, fitError: '' });

    let tempFilePath = '';
    try {
      const file = await this.chooseFitFile();
      tempFilePath = file.path;
      if (!file.name.toLowerCase().endsWith('.fit')) {
        throw new Error(t('fitSelectFile'));
      }
      if (file.size > FIT_MAX_BYTES) {
        throw new Error(t('fitTooBig'));
      }

      const buffer = await this.readFitFile(file.path);
      const fit = parseFit(buffer);
      const summary = summarizeFit(fit);
      const track = buildTrackShape(summary.positions);
      const result: FitResult = { ...summary, track };

      if (summary.distanceKm === null && summary.durationSec === null) {
        throw new Error(t('fitNoRunData'));
      }

      this.setData({
        fitBusy: false,
        fitFileName: file.name,
        fitSummary: result,
        ...fitView(result),
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'FIT_CANCEL') {
        this.setData({ fitBusy: false });
        return;
      }
      const fitErrors: Record<FitErrorCode, MessageKey> = {
        NOT_FIT: 'notFit',
        TRUNCATED: 'truncatedFit',
        BAD_CRC: 'corruptFit',
        BAD_DEFINITION: 'badFitDefinition',
      };
      const message =
        error instanceof FitError
          ? currentLocale() === 'zh'
            ? error.message
            : t(fitErrors[error.code])
          : error instanceof Error
            ? error.message
            : t('fitInvalid');
      this.setData({ fitBusy: false, fitError: message });
    } finally {
      // 文件只读一次：解析完立即删除临时文件（隐私要求，见 issue #6）
      if (tempFilePath) {
        wx.getFileSystemManager().unlink({
          filePath: tempFilePath,
          fail: () => {
            // 临时文件可能已被系统回收
          },
        });
      }
    }
  },

  chooseFitFile(): Promise<{ name: string; path: string; size: number }> {
    return new Promise((resolve, reject) => {
      wx.chooseMessageFile({
        count: 1,
        type: 'file',
        extension: ['fit'],
        success: (res) => {
          const file = res.tempFiles && res.tempFiles[0];
          if (!file || !file.path) {
            reject(new Error(t('fitMissingFile')));
            return;
          }
          resolve({ name: file.name || '', path: file.path, size: file.size || 0 });
        },
        fail: (error) => {
          const message = (error.errMsg || '').toLowerCase();
          if (message.includes('cancel')) {
            reject(new Error('FIT_CANCEL'));
            return;
          }
          reject(new Error(t('fitPickerFailed')));
        },
      });
    });
  },

  readFitFile(filePath: string): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      wx.getFileSystemManager().readFile({
        filePath,
        success: (res) => {
          const data = res.data;
          // DevTools 的文件系统可能返回另一个 JS 上下文创建的 ArrayBuffer，
          // 此时 instanceof 为 false；按内建类型标记识别，真机行为保持一致。
          if (Object.prototype.toString.call(data) === '[object ArrayBuffer]') {
            resolve(data as ArrayBuffer);
            return;
          }
          reject(new Error(t('fitReadFailed')));
        },
        fail: () => reject(new Error(t('fitReadFailed'))),
      });
    });
  },

  /** 把可用字段填入当前草稿，缺失的字段继续沿用表单值 */
  applyFit() {
    const summary = this.data.fitSummary;
    if (!summary) {
      return;
    }
    const durationSec = summary.durationSec === null ? null : Math.round(summary.durationSec);
    const minutesInput =
      durationSec === null ? this.data.minutesInput : String(Math.floor(durationSec / 60));
    const secondsInput = durationSec === null ? this.data.secondsInput : String(durationSec % 60);
    const distanceInput = summary.distanceKm?.toFixed(2) ?? this.data.distanceInput;
    const startedAt = summary.startedAt || this.data.startedAt;
    const track = summary.track;
    const dateKey = summary.dateKey ?? this.data.dateKey;

    const metrics: RunMetrics = {};
    if (summary.avgHeartRate !== null) {
      metrics.avgHeartRate = summary.avgHeartRate;
    }
    if (typeof summary.totalAscentMeters === 'number') {
      metrics.totalAscentMeters = summary.totalAscentMeters;
    }
    if (summary.avgCadence !== null) {
      metrics.cadence = summary.avgCadence;
    }
    if (summary.calories !== null) {
      metrics.calories = summary.calories;
    }

    this.setData({
      dateKey,
      ...dateUi(dateKey),
      distanceInput,
      minutesInput,
      secondsInput,
      startedAt,
      paceLabel: computePaceLabel(distanceInput, minutesInput, secondsInput),
      isDemo: false,
      track: track ?? null,
      metrics: Object.keys(metrics).length > 0 ? metrics : null,
      trackLabel: track ? t('realTrack', { count: track.points.length }) : '',
      fitSummary: null,
      fitCells: [],
      fitMissing: '',
      fitError: '',
      'errors.distance': '',
      'errors.duration': '',
    });
  },

  /**
   * 供自动化验收注入一个 FIT 文件：写进本地用户目录并返回路径。
   * 测试里把 `chooseMessageFile` mock 到这个路径，走完整的解析 / 落库 / 清理链路。
   */
  stageFitFixture(base64: string): string {
    const filePath = `${wx.env.USER_DATA_PATH}/fixture-${Date.now()}.fit`;
    wx.getFileSystemManager().writeFileSync(filePath, base64, 'base64');
    return filePath;
  },

  /** 供自动化验收确认临时文件已清理，UI 不使用 */
  fileExists(filePath: string): boolean {
    try {
      wx.getFileSystemManager().accessSync(filePath);
      return true;
    } catch (_error) {
      return false;
    }
  },

  dismissFit() {
    this.setData({ fitSummary: null, fitCells: [], fitMissing: '', fitError: '' });
  },

  clearTrack() {
    this.setData({ track: null, metrics: null, trackLabel: '' });
  },

  save() {
    if (this.data.fitBusy || this.data.fitSummary || this.data.saving) return;
    const distance = parsePositiveNumber(this.data.distanceInput.replace(',', '.'));
    const seconds = parsePositiveNumber(this.data.secondsInput);
    const durationSec = totalDuration(this.data.minutesInput, this.data.secondsInput);
    const errors = { distance: '', duration: '', temperature: '' };
    const temp = this.data.temperatureInput.trim();
    const temperatureC = temp ? Number(temp) : undefined;

    if (distance < 0.01 || distance > 100) {
      errors.distance = t('distanceError');
    }
    if (durationSec <= 0) {
      errors.duration = t('durationError');
    } else if (seconds >= 60) {
      errors.duration = t('secondsError');
    } else if (durationSec > 86400) {
      errors.duration = t('durationLongError');
    }
    if (temp && (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(temp) || !Number.isFinite(temperatureC))) {
      errors.temperature = t('tempError');
    }

    if (errors.distance || errors.duration || errors.temperature) {
      this.setData({ errors, showMore: this.data.showMore || Boolean(errors.temperature) });
      return;
    }

    const run: RunRecord = {
      date: this.data.dateKey,
      distanceKm: Math.round(distance * 100) / 100,
      durationSec,
      startedAt: this.data.startedAt || '00:00',
      routeName: this.data.routeName.trim() || '未命名路线',
      ...(this.data.feeling ? { feeling: this.data.feeling } : {}),
      ...(temperatureC !== undefined ? { temperatureC } : {}),
      note: this.data.note.trim().replace(/\s+/g, ' '),
      isDemo: false,
      ...(this.data.track ? { track: this.data.track } : {}),
      ...(this.data.metrics ? { metrics: this.data.metrics } : {}),
    };

    if (this.data.editingDate !== run.date && getDayEntry(run.date).run) {
      this.setData({ saving: true });
      wx.showModal({
        title: t('replaceRun'),
        content: t('replaceRunBody', { date: run.date }),
        success: ({ confirm }) => {
          if (confirm) this.commitRun(run);
        },
        complete: () => this.setData({ saving: false }),
      });
      return;
    }
    this.commitRun(run);
  },

  commitRun(run: RunRecord) {
    if (!saveRun(run.date, run)) return;
    this.setData({ isDemo: false, editingDate: run.date });
    if (!this.data.creating) {
      wx.navigateBack();
      return;
    }
    wx.navigateTo({ url: `/pages/gear/gear?date=${this.data.dateKey}&flow=create` });
  },

  cancel() {
    wx.navigateBack({
      fail: () => {
        wx.reLaunch({ url: '/pages/index/index' });
      },
    });
  },
});
