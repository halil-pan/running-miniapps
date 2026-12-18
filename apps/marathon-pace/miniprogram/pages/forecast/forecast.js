const { racePerformance, equivalentTime } = require('../../utils/forecast');
const { DISTANCE_SCALE, formatDuration, formatPace, parseDistance,
  secondsFromTime, timeFromSeconds } = require('../../utils/pace');
const { createRaceBaselineStorage, distances } = require('../../utils/storage');
const { parseDurationInput } = require('../../utils/duration-input');
const { messagesFor, createTranslator, getLocale, distanceLabels, normalizeDistanceInput } = require('../../i18n/index');

const range = length => Array.from({ length }, (_, i) => String(i).padStart(2, '0'));
const emptyTime = [0, 0, 0];

function languagePatch(locale) {
  const m = messagesFor(locale);
  return { locale, m, sourceOptions: distanceLabels(m) };
}

function displayResult(result) {
  return result.error ? result : {
    ...result,
    time: formatDuration(result.seconds),
    pace: formatPace(result.paceSeconds)
  };
}

function displayBaseline({ distanceKm, seconds }) {
  return { distanceKm, seconds, time: formatDuration(seconds) };
}

Page({
  data: {
    ...languagePatch('zh-CN'),
    sourceDistanceIndex: 1,
    customIndex: distances.length,
    sourceDistance: '',
    sourceDistanceInitialValue: '',
    timeRanges: [range(24), range(60), range(60)],
    sourceValue: null,
    sourcePickerValue: emptyTime,
    sourceText: '',
    sourceDraft: '',
    sourceInputError: false,
    baseline: null,
    baselineIsCurrent: false,
    baselineOnly: false,
    fromWorkout: false,
    targetDistance: '',
    target: null,
    equivalents: [],
    hasExtrapolation: false,
    vdot: '',
    sourceError: ''
  },
  onLoad({ distance = '', mode, from } = {}) {
    const locale = getLocale(wx);
    this._storage = createRaceBaselineStorage(wx);
    const baseline = this._storage.load();
    const patch = { ...languagePatch(locale), targetDistance: distance, baselineOnly: mode === 'baseline', fromWorkout: from === 'workout' };
    if (baseline) {
      const preset = distances.indexOf(baseline.distanceKm);
      const customDistance = preset < 0 ? String(baseline.distanceKm) : '';
      const sourceValue = timeFromSeconds(baseline.seconds);
      Object.assign(patch, {
        baseline: displayBaseline(baseline),
        sourceDistanceIndex: preset < 0 ? distances.length : preset,
        sourceDistance: customDistance,
        sourceDistanceInitialValue: customDistance,
        sourceValue,
        sourcePickerValue: sourceValue.slice()
      });
    }
    this.updateForecast(patch);
  },
  onShow() {
    const locale = getLocale(wx);
    if (locale !== this.data.locale) this.updateForecast(languagePatch(locale));
    const { baselineOnly, m } = this.data;
    wx.setNavigationBarTitle({ title: baselineOnly ? m.myBaseline : m.forecastTitle });
  },
  onSourceDistanceChange(event) {
    const sourceDistanceIndex = Number(event.currentTarget.dataset.index);
    if (sourceDistanceIndex === this.data.sourceDistanceIndex) return;
    const patch = { sourceDistanceIndex };
    if (sourceDistanceIndex === distances.length) {
      patch.sourceDistanceInitialValue = this.data.sourceDistance;
    }
    this.updateForecast(patch);
  },
  onCustomInput(event) {
    this.updateForecast({ sourceDistance: normalizeDistanceInput(event.detail.value) });
  },
  dismissKeyboard() { wx.hideKeyboard(); },
  onDurationInput(event) {
    this.setData({ sourceDraft: event.detail.value, sourceInputError: false });
  },
  onDurationCommit() {
    const { sourceDraft, sourceText } = this.data;
    if (sourceDraft === sourceText) return;
    const seconds = parseDurationInput(sourceDraft);
    if (!seconds) {
      this.setData({ sourceDraft: sourceText, sourceInputError: true });
      return;
    }
    this.setSourceTime(timeFromSeconds(seconds));
  },
  onTimeColumnChange(event) {
    const sourcePickerValue = this.data.sourcePickerValue.slice();
    sourcePickerValue[event.detail.column] = event.detail.value;
    this.setData({ sourcePickerValue });
  },
  onTimeChange(event) {
    this.setSourceTime(event.detail.value.map(Number));
  },
  setSourceTime(sourceValue) {
    this.updateForecast({ sourceValue, sourcePickerValue: sourceValue.slice() });
  },
  onTimeCancel() {
    this.setData({ sourcePickerValue: (this.data.sourceValue || emptyTime).slice() });
  },
  onSaveBaseline() {
    const { m, baselineOnly, baselineIsCurrent } = this.data;
    if (!this._race || this._returning || (!baselineOnly && baselineIsCurrent)) return;
    const { seconds, units } = this._race;
    const baseline = { distanceKm: units / DISTANCE_SCALE, seconds };
    if (!this._storage.save(baseline)) return wx.showToast({ title: m.baselineError, icon: 'none' });
    this.updateForecast({ baseline: displayBaseline(baseline) });
    if (!baselineOnly) return;
    this._returning = true;
    wx.navigateBack({ fail: () => {
      this._returning = false;
      wx.showToast({ title: m.baselineSaved, icon: 'none' });
    } });
  },
  onClearBaseline() {
    const { m } = this.data;
    wx.showModal({
      title: m.clearBaseline,
      confirmText: m.remove,
      cancelText: m.cancel,
      success: ({ confirm }) => {
        if (!confirm) return;
        if (this._storage.clear()) this.updateForecast({ baseline: null });
        else wx.showToast({ title: m.baselineError, icon: 'none' });
      }
    });
  },
  onSelectTarget(event) {
    const result = this.data.equivalents[Number(event.currentTarget.dataset.index)];
    if (result?.seconds && result.distanceKm !== Number(this.data.targetDistance)) {
      this.updateForecast({ targetDistance: String(result.distanceKm) });
    }
  },
  onUseTarget() {
    const { target, targetDistance } = this.data;
    if (!target?.seconds || this._returning) return;
    this._returning = true;
    this.getOpenerEventChannel().emit('applyTarget', { distanceKm: Number(targetDistance), seconds: target.seconds });
    wx.navigateBack({ fail: () => { this._returning = false; } });
  },
  updateForecast(patch) {
    const state = { ...this.data, ...patch };
    const t = createTranslator(state.locale);
    const sourceDistance = distances[state.sourceDistanceIndex] ?? state.sourceDistance;
    const seconds = secondsFromTime(state.sourceValue);
    const sourceText = seconds ? formatDuration(seconds) : '';
    const race = state.sourceValue ? racePerformance(sourceDistance, seconds, t) : parseDistance(sourceDistance, t);
    this._race = race.vdot ? race : null;
    const { baseline } = state;
    const baselineIsCurrent = Boolean(this._race && baseline?.distanceKm === race.units / DISTANCE_SCALE &&
      baseline.seconds === seconds);
    const showEquivalents = this._race && !state.baselineOnly;
    const equivalents = showEquivalents ? distances.map((distance, index) => ({
      ...displayResult(equivalentTime(race, distance, t)),
      distanceKm: distance,
      selected: distance === Number(state.targetDistance),
      label: state.sourceOptions[index]
    })) : [];
    this.setData({
      ...patch,
      baselineIsCurrent,
      ...(patch.sourceValue && { sourceDraft: sourceText, sourceInputError: false }),
      sourceText,
      sourceError: race.error || '',
      vdot: this._race ? race.vdot.toFixed(3) : '',
      target: showEquivalents ? displayResult(equivalentTime(race, state.targetDistance, t)) : null,
      equivalents,
      hasExtrapolation: equivalents.some(result => result.extrapolated)
    });
  }
});
