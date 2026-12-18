const { trainingForBaseline, MIN_TRAINING_VDOT, MAX_TRAINING_VDOT } = require('../../utils/training-paces');
const { formatDuration } = require('../../utils/pace');
const { createRaceBaselineStorage } = require('../../utils/storage');
const { workouts } = require('../../utils/workouts');
const { messagesFor, createTranslator, getLocale } = require('../../i18n/index');

const paceTypes = ['E', 'T', 'I', 'M', 'R'];

Page({
  data: { m: messagesFor('zh-CN'), baseline: null, rows: [], rangeNote: '' },

  onShow() {
    const locale = getLocale(wx);
    const m = messagesFor(locale);
    const baseline = createRaceBaselineStorage(wx).load();
    const { vdot, paces } = trainingForBaseline(baseline);
    this.setData({
      m,
      baseline: baseline && { ...baseline, time: formatDuration(baseline.seconds), vdot: vdot.toFixed(3) },
      rows: paces ? paceTypes.map(type => ({
        type,
        title: m[`training${type}`],
        pace: paces[type],
        hasWorkout: workouts.some(workout => workout.type === type)
      })) : [],
      rangeNote: baseline && !paces ? createTranslator(locale)('trainingRange', {
        min: MIN_TRAINING_VDOT, max: MAX_TRAINING_VDOT
      }) : ''
    });
    wx.setNavigationBarTitle({ title: m.trainingTitle });
  },

  onEditBaseline() {
    wx.navigateTo({ url: '/pages/forecast/forecast?mode=baseline' });
  },

  onOpenWorkouts(event) {
    const { type = 'E' } = event.currentTarget.dataset;
    wx.navigateTo({ url: `/pages/workouts/workouts?type=${type}` });
  }
});
