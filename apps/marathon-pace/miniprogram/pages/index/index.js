const { calculate, formatDuration, formatPace, formatPacePlan, parseDistance, secondsFromTime, timeFromSeconds,
  normalizeCheckpointUnits, DISTANCE_SCALE, MAX_CHECKPOINTS, MAX_TARGET_SECONDS, MAX_SPLIT_DELTA,
  splitDeltaLimit, PACE_TOLERANCES } = require('../../utils/pace');
const { createPlanStorage, snapshotState, planPacing, distances, splitModes, MAX_FAVORITES, MAX_NAME_LENGTH } = require('../../utils/storage');
const { createPaceImage, drawPaceImage } = require('../../utils/pace-card');
const { createExportAd } = require('../../utils/export-ad');
const { parseDurationInput, parseClockInput } = require('../../utils/duration-input');
const { messagesFor, createTranslator, getLocale, distanceLabels, normalizeDistanceInput } = require('../../i18n/index');
const albumScope = 'scope.writePhotosAlbum';
const pagePath = 'pages/index/index';
const exportAdUnitId = 'adunit-dc0ede779dbd8d8c';
const targetPresets = [[25, 30, 35], [45, 50, 60], [90, 105, 120], [210, 240, 270], []]
  .map(minutes => minutes.map(value => ({ seconds: value * 60, label: formatDuration(value * 60).slice(0, 5) })));
const pacePresets = [270, 300, 330, 360, 390, 420]
  .map(seconds => ({ seconds, label: formatPace(seconds).replace(/^0/, '') }));
const defaultTargetValue = [4, 0, 0];
const defaultStartPickerValue = [7, 0, 0];
const DISTANCE_DEBOUNCE_MS = 180;
const MAX_KILOMETER_ROWS = 300;
const SPLIT_BATCH_SIZE = 50;
const MAX_CHECKPOINT_QUERY_LENGTH = MAX_CHECKPOINTS * 6 - 1;
const DAY_SECONDS = 86400;
const emptyNow = { nowHint: '', nowKm: '' };
// A first visit shows the inputs but not a plan the user never picked.
const emptySummary = {
  paceText: '', paceRangeText: '', finishDuration: '', finishArrival: '', halfwayText: '',
  finishDistance: '', splitCountText: '', isFullMarathon: false, rows: []
};
const defaultPlan = {
  distanceIndex: 3,
  customDistance: '',
  mode: 'target',
  targetValue: defaultTargetValue,
  paceValue: [0, 6, 0],
  startValue: defaultStartPickerValue,
  splitSelection: '',
  checkpointUnits: []
};
const range = length => Array.from({ length }, (_, i) => String(i).padStart(2, '0'));

function languagePatch(locale) {
  const m = messagesFor(locale);
  return {
    locale,
    m,
    distanceOptions: distanceLabels(m),
    strategyOptions: [
      { value: 'even', label: m.evenPace },
      { value: 'negative', label: m.negativeSplit },
      { value: 'positive', label: m.positiveSplit }
    ]
  };
}

// Where the plan stands at a wall-clock time, for the splits sheet. Only the clock part of the
// start is known, so both readings of that clock are tried (today and yesterday) and the one
// closest to the plan window wins; an overnight plan therefore keeps counting after 00:00.
// Rows are the splits themselves: the marked one is the next point on the way, so its pace and
// the distance left to it answer both questions.
function planAt({ rows, startValue, nowMs, t }) {
  if (!rows.length || !startValue || nowMs === undefined) return emptyNow;
  const startSeconds = secondsFromTime(startValue);
  const clock = new Date(nowMs);
  const nowSeconds = clock.getHours() * 3600 + clock.getMinutes() * 60 + clock.getSeconds();
  const total = rows[rows.length - 1].elapsedSeconds;
  const behind = nowSeconds - startSeconds;
  // 0 inside the plan, otherwise seconds until the start or since the finish.
  const gapToPlan = seconds => seconds < 0 ? -seconds : seconds > total ? seconds - total : 0;
  const today = gapToPlan(behind);
  const yesterday = gapToPlan(behind + DAY_SECONDS);
  const elapsed = yesterday < today ? behind + DAY_SECONDS : behind;
  if (gapToPlan(elapsed) > 0) {
    return elapsed < 0
      ? { nowHint: t('nowBeforeStart', { time: formatDuration(startSeconds) }), nowKm: '' }
      : { nowHint: t('nowFinished', { time: rows[rows.length - 1].finishTime }), nowKm: '' };
  }
  const index = Math.max(0, rows.findIndex(row => elapsed <= row.elapsedSeconds));
  const row = rows[index];
  const segmentSeconds = row.elapsedSeconds - (index ? rows[index - 1].elapsedSeconds : 0);
  // Inside a segment the pace is constant, so the time left scales to the kilometers left.
  const left = segmentSeconds > 0 ? (row.elapsedSeconds - elapsed) * Number(row.segmentKm) / segmentSeconds : 0;
  return {
    nowHint: t('nowNext', { pace: row.segmentPaceText, km: String(Math.round(left * 10) / 10) }),
    nowKm: row.km
  };
}

// calculate() reports one message for the whole plan, and the result card sits far below the
// entries. The page keeps the message next to the entry that produced it, so it names that
// entry here: the distance, the time entry in play, the half-time gap, or the start clock.
function errorEntry(state, result, distanceError) {
  if (result.ok) return '';
  if (distanceError) return 'distance';
  if (secondsFromTime(state.mode === 'pace' ? state.paceValue : state.targetValue) === null) return state.mode;
  if (result.strategyError) return 'delta';
  if (state.startValue && secondsFromTime(state.startValue) === null) return 'start';
  // A finish time past 23:59:59 comes from the distance and the time together; the time entry
  // is the one the user can still change on the spot.
  return state.mode;
}

function homeNavigation() {
  const { statusBarHeight = 0, windowWidth = 0 } = wx.getWindowInfo?.() || {};
  const menu = wx.getMenuButtonBoundingClientRect?.();
  const hasMenu = menu?.height > 0 && menu.top >= statusBarHeight && menu.left > 0 && menu.left < windowWidth;
  const top = hasMenu ? menu.top : statusBarHeight;
  const bar = hasMenu ? menu.height : 44;
  return { top, bar, height: 2 * top - statusBarHeight + bar, right: hasMenu ? windowWidth - menu.left + 8 : 100 };
}

function sharePath(query) {
  return `/${pagePath}${query ? '?' + query : ''}`;
}

function calculationInput(state) {
  return {
    distance: distances[state.distanceIndex] ?? state.customDistance,
    targetValue: state.targetValue,
    paceValue: state.mode === 'pace' ? state.paceValue : undefined,
    startValue: state.startValue || undefined,
    strategy: state.strategy,
    deltaSeconds: secondsFromTime([0, ...state.deltaValue]),
    paceTolerance: state.paceTolerance,
    checkpointUnits: state.splitSelection === 'custom' ? state.checkpointUnits : undefined
  };
}

function secondsFromQuery(value) {
  if (typeof value !== 'string' || !/^\d{1,5}$/.test(value)) return null;
  const seconds = Number(value);
  return seconds <= MAX_TARGET_SECONDS ? seconds : null;
}

function checkpointsFromQuery(value, finish) {
  if (typeof value !== 'string' || value.length > MAX_CHECKPOINT_QUERY_LENGTH ||
      !/^[0-9a-z]{1,5}(?:\.[0-9a-z]{1,5})*$/.test(value)) return [];
  const points = value.split('.');
  if (points.length > MAX_CHECKPOINTS) return [];
  return normalizeCheckpointUnits(points.map(point => parseInt(point, 36)), finish);
}

function pacePlanPatch(query) {
  if (query.pacePlan !== '1') return null;
  const { distanceKm, mode, split } = query;
  const { units } = parseDistance(distanceKm);
  const seconds = secondsFromQuery(query.seconds);
  const startSeconds = query.startSeconds === undefined ? null : secondsFromQuery(query.startSeconds);
  if (!units || !seconds || !['target', 'pace'].includes(mode) || !splitModes.includes(split) ||
      (query.startSeconds !== undefined && startSeconds === null)) return null;

  const distanceIndex = distances.indexOf(Number(distanceKm));
  const customDistance = distanceIndex === -1 ? String(Number(distanceKm)) : '';
  const strategy = query.s === 'n' ? 'negative' : query.s === 'p' ? 'positive' : 'even';
  const deltaSeconds = secondsFromQuery(query.d) ?? 0;
  const deltaLimit = mode === 'target' && strategy !== 'even' ? splitDeltaLimit(seconds) : MAX_SPLIT_DELTA;
  return {
    ...defaultPlan,
    distanceIndex: distanceIndex === -1 ? distances.length : distanceIndex,
    customDistance,
    mode,
    strategy,
    deltaValue: timeFromSeconds(deltaSeconds <= deltaLimit ? deltaSeconds : 0).slice(1),
    paceTolerance: secondsFromQuery(query.t),
    [`${mode}Value`]: timeFromSeconds(seconds),
    startValue: startSeconds === null ? null : timeFromSeconds(startSeconds),
    splitSelection: split,
    checkpointUnits: split === 'custom' ? checkpointsFromQuery(query.points, units) : []
  };
}

function restorePlanPatch(state) {
  const pacing = planPacing(state);
  return {
    checkpointUnits: [],
    ...snapshotState(state),
    ...pacing,
    checkpointDraft: '',
    checkpointErrorKey: '',
    customDistanceInitialValue: state.customDistance,
    targetPickerValue: state.targetValue.slice(),
    pacePickerValue: state.paceValue.slice(),
    startPickerValue: (state.startValue || defaultStartPickerValue).slice(),
    deltaPickerValue: pacing.deltaValue.slice()
  };
}

const companion = require('../../companion');

Page({
  data: {
    canOpenRotd: Boolean(companion.appId),
    openingRotd: false,
    animateMode: false,
    ...languagePatch('zh-CN'),
    ...restorePlanPatch(defaultPlan),
    checkpointError: '',
    timeRanges: [range(24), range(60), range(60)],
    favorites: [],
    maxFavorites: MAX_FAVORITES,
    replaceMode: false,
    needsAlbumPermission: false,
    exportOpen: false,
    exporting: false,
    exportKind: 'card',
    exportNeedsAd: false,
    deltaRanges: [range(Math.floor(MAX_SPLIT_DELTA / 60) + 1), range(60)],
    deltaText: '',
    strategyError: '',
    splitOpen: false,
    favoritesOpen: false,
    advancedOpen: false,
    advancedSummary: '',
    splitCountText: '',
    timePresets: [],
    selectedPresetSeconds: 0,
    distanceText: '',
    targetText: '',
    targetDraft: '',
    targetInputError: false,
    paceDraft: '',
    paceInputError: false,
    startDraft: '',
    startInputError: false,
    startText: '',
    error: '',
    errorField: '',
    paceText: '',
    paceTolerances: PACE_TOLERANCES,
    paceRangeText: '',
    finishDuration: '',
    finishArrival: '',
    showStickyResult: false,
    halfwayText: '',
    finishDistance: '',
    keySplits: false,
    splitMode: '',
    checkpoints: [],
    splitLimitText: '',
    isFullMarathon: false,
    rows: [],
    emptyResult: false,
    staleResult: false
  },
  onLoad(query = {}) {
    this._planStorage = createPlanStorage(wx);
    // Rewarded ads are created once per page, before the result card needs the label.
    this._exportAd = createExportAd(wx, exportAdUnitId);
    const locale = getLocale(wx);
    const sharedPlan = pacePlanPatch(query);
    const lastState = sharedPlan ? null : this._planStorage.loadLastState();
    // Only a shared or saved plan may fill the card on open.
    this._firstRun = !sharedPlan && !lastState;
    const state = sharedPlan || lastState || defaultPlan;
    this.updateCalculation({
      ...languagePatch(locale),
      ...restorePlanPatch(state),
      navigation: homeNavigation(),
      favorites: this._planStorage.loadFavorites(),
      exportNeedsAd: Boolean(this._exportAd)
    }, { initial: true });
    this._onAppShow = ({ path, query: incoming = {} }) => {
      if (path !== pagePath) return;
      const plan = pacePlanPatch(incoming);
      if (plan) this.updateCalculation(restorePlanPatch(plan));
    };
    wx.onAppShow(this._onAppShow);
  },
  onShow() {
    const locale = getLocale(wx);
    if (locale !== this.data.locale) this.updateCalculation(languagePatch(locale), { initial: true });
    wx.setNavigationBarTitle({ title: this.data.m.appTitle });
    wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] });
    if (this._showAppliedTarget) {
      this._showAppliedTarget = false;
      wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    }
  },
  onHide() {
    if (this._pendingDistance !== undefined) this.updateCalculation();
    this._planStorage.flushLastState();
  },
  onPageScroll({ scrollTop }) {
    this.updateStickyResult(scrollTop);
  },
  onResize() {
    this.setData({ navigation: homeNavigation(), animateMode: false }, () => this.measureResultBottom(this._result));
  },
  onBackToTop() {
    wx.pageScrollTo({ scrollTop: 0, duration: 300 });
  },
  updateStickyResult(scrollTop) {
    const showStickyResult = Boolean(this._result?.ok && scrollTop >= this._resultBottom);
    if (showStickyResult !== this.data.showStickyResult) this.setData({ showStickyResult });
  },
  onDistanceTransitionEnd() {
    // The immediate measurement may precede the last frame of the disclosure.
    this.measureResultBottom(this._result);
  },
  measureResultBottom(result) {
    if (!result?.ok || result !== this._result) return;
    const query = this.createSelectorQuery();
    query.select('#result-card').boundingClientRect();
    query.selectViewport().scrollOffset();
    query.exec(([card, viewport]) => {
      if (!card || !viewport || result !== this._result) return;
      this._resultBottom = card.bottom + viewport.scrollTop - this.data.navigation.height;
      this.updateStickyResult(viewport.scrollTop);
    });
  },
  onUnload() {
    wx.offAppShow(this._onAppShow);
    this._planStorage.flushLastState();
    clearTimeout(this._distanceTimer);
    this._pendingDistance = undefined;
    this._result = null;
    this._exportAd?.dispose();
  },
  onDistanceChange(event) {
    const distanceIndex = Number(event.currentTarget.dataset.index);
    if (distanceIndex === this.data.distanceIndex) return;
    const patch = { distanceIndex, splitSelection: this.data.splitSelection === 'custom' ? 'custom' : '', checkpointErrorKey: '' };
    if (distanceIndex === distances.length) {
      // Restore the last edit when reopening without writing per keypress.
      patch.customDistanceInitialValue = this.data.customDistance;
    }
    this.updateCalculation(patch);
  },
  onCustomInput(event) {
    if (this.data.distanceIndex !== distances.length) return;
    this._pendingDistance = normalizeDistanceInput(event.detail.value);
    clearTimeout(this._distanceTimer);
    this._distanceTimer = setTimeout(() => this.updateCalculation(), DISTANCE_DEBOUNCE_MS);
  },
  onModeChange(event) {
    const mode = event.currentTarget.dataset.mode;
    const previousMode = this.data.mode;
    if (mode === previousMode) return;
    if (this._pendingDistance !== undefined) this.updateCalculation();
    const patch = { mode, animateMode: true };
    // Keep the original input when returning from an unedited, rounded conversion.
    if (mode === this._modeSource) {
      this.updateCalculation(patch);
      return;
    }
    // The first visit has editable defaults but no displayed result to convert yet.
    const result = this._result ?? calculate(calculationInput(this.data), createTranslator(this.data.locale));
    if (result.ok) {
      const seconds = mode === 'pace' ? Math.round(result.paceSeconds) : result.targetSeconds;
      if (seconds >= 1 && seconds <= MAX_TARGET_SECONDS) {
        const value = timeFromSeconds(seconds);
        patch[`${mode}Value`] = value;
        patch[`${mode}PickerValue`] = value.slice();
      }
    }
    this.updateCalculation(patch);
    if (patch[`${mode}Value`]) this._modeSource = previousMode;
  },
  onTimePreset(event) {
    const { kind, seconds } = event.currentTarget.dataset;
    const value = timeFromSeconds(Number(seconds));
    this.updateCalculation({ [`${kind}Value`]: value, [`${kind}PickerValue`]: value.slice() });
  },
  onOpenForecast() {
    if (this._pendingDistance !== undefined) this.updateCalculation();
    const { distance } = calculationInput(this.data);
    const { error } = parseDistance(distance, createTranslator(this.data.locale));
    if (error) {
      wx.showToast({ title: error, icon: 'none' });
      return;
    }
    wx.navigateTo({
      url: `/pages/forecast/forecast?distance=${encodeURIComponent(distance)}`,
      events: {
        applyTarget: ({ distanceKm, seconds }) => {
          const patch = { targetValue: timeFromSeconds(seconds), mode: 'target' };
          if (distanceKm !== Number(distance)) {
            const preset = distances.indexOf(distanceKm);
            patch.distanceIndex = preset < 0 ? distances.length : preset;
            if (preset < 0) patch.customDistance = patch.customDistanceInitialValue = String(distanceKm);
            patch.splitSelection = this.data.splitSelection === 'custom' ? 'custom' : '';
            patch.checkpointErrorKey = '';
          }
          const { strategy, deltaSeconds } = calculationInput(this.data);
          if (strategy !== 'even' && deltaSeconds > splitDeltaLimit(seconds)) {
            patch.deltaValue = [0, 0];
            patch.deltaPickerValue = [0, 0];
          }
          this.updateCalculation(patch);
          this._showAppliedTarget = true;
        }
      }
    });
  },
  onOpenTraining() {
    wx.navigateTo({ url: '/pages/training/training' });
  },
  onToggleAdvanced() {
    this.setData({ advancedOpen: !this.data.advancedOpen });
  },
  // The one clock read per open. Nothing ticks while the sheet is up; a later open reads again.
  _now() { return Date.now(); },
  nowPosition(nowMs, startValue = this.data.startValue, locale = this.data.locale) {
    const result = this._result;
    return planAt({
      rows: result?.ok ? result.rows : [],
      startValue,
      nowMs,
      t: createTranslator(locale)
    });
  },
  onOpenSplits() {
    if (!this.data.finishDuration || this.data.splitOpen || this.data.staleResult) return;
    this._nowMs = this._now();
    this.setData({ splitOpen: true, ...this.nowPosition(this._nowMs) });
  },
  onOpenRotd() {
    if (!this.data.canOpenRotd || this.data.openingRotd || !this.data.finishDuration || this.data.staleResult) return;
    const title = this.data.m.openRotdError;
    if (!wx.navigateToMiniProgram) {
      wx.showToast({ title, icon: 'none' });
      return;
    }
    this.setData({ openingRotd: true });
    wx.navigateToMiniProgram({
      appId: companion.appId,
      path: 'pages/index/index',
      envVersion: wx.getAccountInfoSync?.().miniProgram.envVersion === 'trial' ? 'trial' : 'release',
      fail: ({ errMsg }) => {
        if (!/\bcancel\b/i.test(errMsg ?? '')) wx.showToast({ title, icon: 'none' });
      },
      complete: () => this.setData({ openingRotd: false })
    });
  },

  onOpenFavorites() {
    if (this.data.favoritesOpen) return;
    this.setData({ favoritesOpen: true, replaceMode: false });
  },
  // One page-container hosts every sheet; only the first renders.
  onCloseSheet() {
    if (this.data.splitOpen) this.setData({ splitOpen: false });
    else if (this.data.favoritesOpen) this.setData({ favoritesOpen: false, replaceMode: false });
    else this.onCloseExport();
  },
  onStrategyChange(event) {
    this.updateCalculation({ strategy: event.currentTarget.dataset.strategy });
  },
  onPaceToleranceChange(event) {
    const paceTolerance = Number(event.currentTarget.dataset.seconds);
    if (paceTolerance !== this.data.paceTolerance) this.updateCalculation({ paceTolerance });
  },
  onSplitChange(event) {
    this.updateCalculation({ splitSelection: event.currentTarget.dataset.split, checkpointDraft: '', checkpointErrorKey: '' });
  },
  onCheckpointInput(event) {
    this.setData({ checkpointDraft: event.detail.value, ...(this.data.checkpointErrorKey && { checkpointErrorKey: '', checkpointError: '' }) });
  },
  onAddCheckpoint(event) {
    const raw = normalizeDistanceInput(event.detail?.value ?? this.data.checkpointDraft);
    const { units, error } = parseDistance(raw, key => key);
    const distance = this.data.distanceIndex === distances.length
      ? this._pendingDistance ?? this.data.customDistance : distances[this.data.distanceIndex];
    const { units: finish } = parseDistance(distance);
    const points = this.data.checkpointUnits;
    let checkpointErrorKey = error;
    if (!checkpointErrorKey) {
      if (!finish) checkpointErrorKey = 'checkpointMissingDistance';
      else if (units > finish) checkpointErrorKey = 'checkpointOutside';
      else if (units === finish) checkpointErrorKey = 'checkpointFinish';
      else if (points.includes(units)) checkpointErrorKey = 'checkpointDuplicate';
      else if (points.length >= MAX_CHECKPOINTS) checkpointErrorKey = 'checkpointLimit';
    }
    if (checkpointErrorKey) {
      const t = createTranslator(this.data.locale);
      this.setData({ checkpointErrorKey, checkpointError: t(checkpointErrorKey, { max: MAX_CHECKPOINTS }) });
      return;
    }
    this.updateCalculation({ checkpointUnits: normalizeCheckpointUnits([...points, units]), checkpointDraft: '', checkpointErrorKey: '' });
  },
  onRemoveCheckpoint(event) {
    const units = Number(event.currentTarget.dataset.units);
    this.updateCalculation({ checkpointUnits: this.data.checkpointUnits.filter(point => point !== units), checkpointErrorKey: '' });
  },
  onTimeInput(event) {
    const { kind } = event.currentTarget.dataset;
    this.setData({ [`${kind}Draft`]: event.detail.value, [`${kind}InputError`]: false });
  },
  onTimeCommit(event) {
    const { kind } = event.currentTarget.dataset;
    // An empty start draft means no start time yet, not a typo: no error and no invented 07:00.
    if (kind === 'start' && !this.data.startDraft) return this.setData({ startInputError: false });
    const value = this.data[`${kind}Value`];
    const seconds = (kind === 'start' ? parseClockInput : parseDurationInput)(this.data[`${kind}Draft`]);
    if (seconds === null) {
      this.setData({ [`${kind}Draft`]: value ? formatDuration(secondsFromTime(value)) : '', [`${kind}InputError`]: true });
    } else if (seconds === secondsFromTime(value)) {
      this.setData({ [`${kind}Draft`]: formatDuration(seconds) });
    } else {
      this.updateCalculation({ [`${kind}Value`]: timeFromSeconds(seconds) });
    }
  },
  onTimeColumnChange(event) {
    const kind = event.currentTarget.dataset.kind;
    const value = this.data[`${kind}PickerValue`].slice();
    value[event.detail.column] = event.detail.value;
    this.setData({ [`${kind}PickerValue`]: value });
  },
  onTimeChange(event) {
    const kind = event.currentTarget.dataset.kind;
    const value = event.detail.value.map(Number);
    this.updateCalculation({ [`${kind}Value`]: value, [`${kind}PickerValue`]: value.slice() });
  },
  onTimeCancel(event) {
    const kind = event.currentTarget.dataset.kind;
    const value = this.data[`${kind}Value`] || defaultStartPickerValue;
    this.setData({ [`${kind}PickerValue`]: value.slice() });
  },
  onClearStart() {
    this.updateCalculation({ startValue: null, startPickerValue: defaultStartPickerValue.slice() });
  },
  onShareAppMessage() {
    const { title, query } = this.sharePlan();
    return { title, path: sharePath(query) };
  },
  onShareTimeline() {
    return this.sharePlan();
  },
  sharePlan() {
    const result = this._result;
    const { locale, m, distanceOptions, distanceIndex, mode, startValue, splitSelection, splitMode, checkpointUnits, finishDuration } = this.data;
    if (!result?.ok) return { title: m.appTitle, query: '' };
    const t = createTranslator(locale);
    const parameters = {
      pacePlan: 1,
      distanceKm: result.distanceKm,
      mode,
      seconds: secondsFromTime(this.data[`${mode}Value`]),
      split: splitSelection || splitMode
    };
    if (startValue) parameters.startSeconds = secondsFromTime(startValue);
    const { strategy, deltaSeconds, paceTolerance } = calculationInput(this.data);
    if (strategy !== 'even') parameters.s = strategy[0];
    if (deltaSeconds > 0 && deltaSeconds <= MAX_SPLIT_DELTA) parameters.d = deltaSeconds;
    if (paceTolerance) parameters.t = paceTolerance;
    if (result.customSplits) {
      const { units: finish } = parseDistance(result.distanceKm);
      parameters.points = normalizeCheckpointUnits(checkpointUnits, finish).map(units => units.toString(36)).join('.');
    }
    const query = Object.entries(parameters).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
    const distance = distanceIndex === distances.length ? t('kmValue', { km: result.distanceKm }) : distanceOptions[distanceIndex];
    const pace = `${result.paceText} ${m.perKm}`;
    const title = t(mode === 'pace' ? 'shareByPace' : 'shareByTarget', { distance, pace, time: finishDuration });
    return { title, query };
  },
  // A full list has no free slot, so the same button asks which saved plan to overwrite.
  onSaveFavorite() {
    if (!this._result?.ok || this.data.staleResult) return;
    if (this.data.favorites.length >= MAX_FAVORITES) {
      this.setData({ replaceMode: true });
      return;
    }
    const { m, locale, finishDuration } = this.data;
    const t = createTranslator(locale);
    const state = snapshotState(this.data);
    const defaultName = `${t('kmValue', { km: this._result.distanceKm })} · ${finishDuration}`;
    wx.showModal({
      title: m.favoriteSave,
      editable: true,
      placeholderText: defaultName,
      confirmText: m.save,
      cancelText: m.cancel,
      success: ({ confirm, content }) => {
        if (!confirm) return;
        const name = (content || '').trim() || defaultName;
        if (Array.from(name).length > MAX_NAME_LENGTH) {
          wx.showToast({ title: t('favoriteNameLimit', { max: MAX_NAME_LENGTH }), icon: 'none' });
          return;
        }
        this.saveFavorites([{ name, updatedAt: this.nextFavoriteTime(), state }, ...this.data.favorites]);
      }
    });
  },
  // Keep the slot's name and overwrite only the plan; the replaced one moves to the front.
  onReplaceFavorite(event) {
    if (!this._result?.ok || this.data.staleResult) return;
    const updatedAt = Number(event.currentTarget.dataset.updatedAt);
    const index = this.data.favorites.findIndex(item => item.updatedAt === updatedAt);
    if (index < 0) return;
    const replaced = { name: this.data.favorites[index].name, updatedAt: this.nextFavoriteTime(), state: snapshotState(this.data) };
    const others = this.data.favorites.filter(item => item.updatedAt !== updatedAt);
    if (this.saveFavorites([replaced, ...others])) this.setData({ replaceMode: false });
  },
  nextFavoriteTime() {
    let updatedAt = Date.now();
    while (this.data.favorites.some(item => item.updatedAt === updatedAt)) updatedAt++;
    return updatedAt;
  },
  onLoadFavorite(event) {
    const updatedAt = Number(event.currentTarget.dataset.updatedAt);
    const favorite = this.data.favorites.find(item => item.updatedAt === updatedAt);
    if (!favorite) return;
    this.updateCalculation({ ...restorePlanPatch(favorite.state), favoritesOpen: false });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  onDeleteFavorite(event) {
    const { m } = this.data;
    const updatedAt = Number(event.currentTarget.dataset.updatedAt);
    const favorite = this.data.favorites.find(item => item.updatedAt === updatedAt);
    if (!favorite) return;
    wx.showModal({
      title: m.favoriteDelete,
      content: favorite.name,
      confirmText: m.remove,
      cancelText: m.cancel,
      success: ({ confirm }) => {
        if (confirm) this.saveFavorites(this.data.favorites.filter(item => item.updatedAt !== updatedAt));
      }
    });
  },
  saveFavorites(favorites) {
    if (!this._planStorage.saveFavorites(favorites)) {
      wx.showToast({ title: this.data.m.favoriteError, icon: 'none' });
      return false;
    }
    this.setData({ favorites });
    return true;
  },
  onExportImage() {
    if (this._exporting || this.data.exportOpen) return;
    if (this._pendingDistance !== undefined) this.updateCalculation();
    if (!this._result?.ok) return;
    this.setData({ exportOpen: true, exportKind: 'card', exportNeedsAd: Boolean(this._exportAd) });
  },
  onSelectExportKind(event) {
    this.setData({ exportKind: event.currentTarget.dataset.kind });
  },
  onCloseExport() {
    if (this.data.exportOpen) this.setData({ exportOpen: false });
  },
  async onGenerateImage() {
    const result = this._result;
    if (this._exporting || !this.data.exportOpen || !result?.ok) return;
    const { startText, m, locale, exportKind: kind } = this.data;
    const t = createTranslator(locale);
    const input = calculationInput(this.data);
    const entrancePath = sharePath(this.sharePlan().query);
    this._exporting = true;
    this.setData({ exporting: true });
    this.onCloseExport();
    let failureMessage = m.exportError;
    try {
      if (this._exportAd) {
        const canExport = await this._exportAd.play();
        if (!this._result) return;
        if (!canExport) {
          wx.showToast({ title: m.exportAdIncomplete, icon: 'none' });
          return;
        }
      }
      // Key splits omit 2 km points; every kilometer is here.
      const imageResult = kind === 'band' && !result.customSplits
        ? calculate({ ...input, checkpointUnits: undefined }, t)
        : result;
      const image = createPaceImage(imageResult, { kind, startText, t });
      const filePath = await this.exportPaceImage(image);
      if (!this._result) return;
      const { tapIndex: action } = await wx.showActionSheet({
        ...(kind === 'band' && { alertText: m.printBand }),
        itemList: [m.saveToAlbum, m.shareImage]
      });
      if (action === 0) {
        failureMessage = m.saveImageError;
        await this.savePaceImage(filePath);
      } else {
        failureMessage = m.shareImageError;
        await wx.showShareImageMenu({ path: filePath, entrancePath, needShowEntrance: true });
      }
    } catch (error) {
      if (!/cancel/i.test(error?.errMsg || '')) wx.showToast({ title: failureMessage, icon: 'none' });
    } finally {
      this._exporting = false;
      this.setData({ exporting: false });
    }
  },
  exportPaceImage(image) {
    return new Promise((resolve, reject) => {
      this.createSelectorQuery().select('#pace-image-canvas').fields({ node: true }).exec(([selection]) => {
        try {
          const canvas = selection.node;
          drawPaceImage(canvas, image);
          wx.canvasToTempFilePath({
            canvas,
            width: image.width,
            height: image.height,
            destWidth: image.width,
            destHeight: image.height,
            fileType: 'png',
            success: ({ tempFilePath }) => resolve(tempFilePath),
            fail: reject
          });
        } catch (error) {
          reject(error);
        }
      });
    });
  },
  async savePaceImage(filePath) {
    const { m } = this.data;
    try {
      await wx.saveImageToPhotosAlbum({ filePath });
    } catch (error) {
      if (/cancel/i.test(error?.errMsg || '')) return;
      const setting = await wx.getSetting().catch(() => null);
      if (setting?.authSetting?.[albumScope] !== false &&
          !/auth (deny|denied|reject)|authorize:fail|permission denied/i.test(error?.errMsg || '')) throw error;

      this._pendingAlbumImage = filePath;
      this.setData({ needsAlbumPermission: true });
      wx.showToast({ title: m.allowAlbumFirst, icon: 'none' });
      return;
    }
    this._pendingAlbumImage = null;
    if (this.data.needsAlbumPermission) this.setData({ needsAlbumPermission: false });
    wx.showToast({ title: m.albumSaved, icon: 'success' });
  },
  async onOpenAlbumSetting() {
    const filePath = this._pendingAlbumImage;
    if (!filePath || this._exporting) return;
    this._exporting = true;
    try {
      // WeChat requires a direct button tap to open settings.
      const { authSetting } = await wx.openSetting();
      if (authSetting?.[albumScope]) await this.savePaceImage(filePath);
      else wx.showToast({ title: this.data.m.albumDisabled, icon: 'none' });
    } catch {
      wx.showToast({ title: this.data.m.actionError, icon: 'none' });
    } finally {
      this._exporting = false;
    }
  },
  onCopyPlan() {
    if (!this._result?.ok) return;
    const { locale, m } = this.data;
    const data = formatPacePlan(calculationInput(this.data), { t: createTranslator(locale) });
    if (!data) return;
    wx.setClipboardData({
      data,
      fail() {
        wx.showToast({ title: m.copyError, icon: 'none' });
      }
    });
  },
  dismissKeyboard() {
    if (this.data.distanceIndex === distances.length) wx.hideKeyboard();
  },
  updateCalculation(patch = {}, { initial = false } = {}) {
    clearTimeout(this._distanceTimer);
    this._distanceTimer = undefined;
    if (this._pendingDistance !== undefined) {
      patch = { customDistance: this._pendingDistance, ...patch };
      this._pendingDistance = undefined;
    }
    if (patch.targetValue || patch.paceValue || patch.distanceIndex !== undefined || patch.customDistance !== undefined) {
      this._modeSource = undefined;
    }
    // The first visit shows hints until the user changes an input.
    const firstRun = Boolean(this._firstRun) && initial;
    if (!initial) this._firstRun = false;
    const state = Object.assign({}, this.data, patch);
    const t = createTranslator(state.locale);
    const input = calculationInput(state);
    const presetDistance = distances[state.distanceIndex];
    const distanceKm = Number(input.distance);
    const requestedSplit = state.splitSelection || (distanceKm > 10 ? 'key' : 'kilometers');
    const splitLimited = requestedSplit === 'kilometers' && distanceKm > MAX_KILOMETER_ROWS;
    const splitMode = splitLimited ? 'key' : requestedSplit;
    const targetSeconds = secondsFromTime(state.targetValue);
    const targetText = formatDuration(targetSeconds);
    const paceSeconds = secondsFromTime(state.paceValue);
    const startText = state.startValue ? formatDuration(secondsFromTime(state.startValue)) : '';
    const strategyLabel = (state.strategyOptions || [])
      .find(option => option.value === state.strategy)?.label || state.m.evenPace;
    const startSummary = startText ? t('startAt', { time: startText }) : state.m.noStart;
    const advancedSummary = state.mode === 'target' ? `${strategyLabel} · ${startSummary}` : startSummary;
    const result = calculate({ ...input, keySplits: splitMode === 'key' }, t);
    const distanceError = parseDistance(input.distance).error;
    const keySplits = splitMode === 'key' || (splitMode === 'custom' && !result.customSplits);
    const { units: finishUnits } = parseDistance(input.distance);
    const finish = result.rows[result.rows.length - 1];
    const firstRows = result.rows.slice(0, SPLIT_BATCH_SIZE);
    const summary = {
      paceText: result.paceText,
      paceRangeText: result.paceRangeText || '',
      finishDuration: finish ? finish.time : '',
      finishArrival: finish ? finish.finishTime : '',
      halfwayText: result.halfway ? result.halfway.finishTime || result.halfway.time : '',
      finishDistance: finish ? finish.km : '',
      splitCountText: t('splitCount', { count: result.rows.length }),
      isFullMarathon: Boolean(result.halfway),
      rows: firstRows
    };
    // A wrong time or gap keeps the last numbers and turns copy, share and export off; a broken
    // distance leaves nothing to show.
    const stale = !result.ok && !firstRun && Boolean(this._lastSummary) && !distanceError;
    this._result = firstRun ? null : result;
    if (result.ok && !firstRun) {
      this._lastSummary = { ...summary };
      this._planStorage.queueLastState(state);
    } else {
      this._resultBottom = undefined;
    }
    const timePatch = {};
    for (const kind of ['target', 'pace', 'start']) {
      if (patch[`${kind}Value`] !== undefined) timePatch[`${kind}PickerValue`] = (state[`${kind}Value`] || defaultStartPickerValue).slice();
    }
    this.setData(Object.assign({}, patch, {
      ...timePatch,
      timePresets: state.mode === 'target' ? targetPresets[state.distanceIndex] : pacePresets,
      selectedPresetSeconds: state.mode === 'target' ? targetSeconds : paceSeconds,
      distanceText: presetDistance > 10 ? t('kmValue', { km: presetDistance }) : '',
      targetText,
      targetDraft: targetText,
      paceDraft: formatDuration(paceSeconds),
      startText,
      startDraft: startText,
      targetInputError: false,
      paceInputError: false,
      startInputError: false,
      advancedSummary,
      deltaText: state.deltaValue.map(value => String(value).padStart(2, '0')).join(':'),
      strategyError: result.strategyError ? `${state.m.halfTimeGap} ≤ ${formatPace(splitDeltaLimit(targetSeconds))}` : '',
      ...(result.strategyError && { advancedOpen: true }),
      error: result.error,
      errorField: errorEntry(state, result, distanceError),
      checkpointError: state.checkpointErrorKey ? t(state.checkpointErrorKey, { max: MAX_CHECKPOINTS }) : '',
      ...(firstRun ? emptySummary : stale ? this._lastSummary : summary),
      // Rows or labels may change while the sheet is open; the clock reading never does.
      ...(state.splitOpen && result.ok && !firstRun && this._nowMs !== undefined
        ? this.nowPosition(this._nowMs, state.startValue, state.locale) : emptyNow),
      emptyResult: firstRun,
      staleResult: stale,
      ...((!result.ok || firstRun) && { showStickyResult: false }),
      keySplits,
      splitMode,
      checkpoints: state.checkpointUnits.map(units => ({ units, km: units / DISTANCE_SCALE, active: units < finishUnits })),
      splitLimitText: splitLimited ? t('splitLimit', { max: MAX_KILOMETER_ROWS }) : ''
    }), result.ok && !firstRun ? () => {
      this.measureResultBottom(result);
      if (firstRows.length < result.rows.length) this.appendSplitRows(result, firstRows.length);
    } : undefined);
  },
  appendSplitRows(result, offset) {
    if (result !== this._result) return;
    const patch = {};
    const end = Math.min(offset + SPLIT_BATCH_SIZE, result.rows.length);
    for (let index = offset; index < end; index += 1) {
      patch[`rows[${index}]`] = result.rows[index];
    }
    this.setData(patch, end < result.rows.length ? () => this.appendSplitRows(result, end) : undefined);
  }
});
