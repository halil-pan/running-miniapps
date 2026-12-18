const { messagesFor, createTranslator, getLocale } = require('../../i18n/index');
const { createRaceBaselineStorage } = require('../../utils/storage');
const { trainingForBaseline, MIN_TRAINING_VDOT, MAX_TRAINING_VDOT } = require('../../utils/training-paces');
const { workouts } = require('../../utils/workouts');
const { timeline } = require('./timeline');

Page({
  data: {
    m: messagesFor('zh-CN'),
    types: workouts.map(({ type }) => type),
    selected: 'E',
    plans: {},
    vdot: '',
    needsBaseline: false,
    rangeNote: ''
  },

  onLoad({ type } = {}) {
    if (this.data.types.includes(type)) this.setData({ selected: type });
  },

  onShow() {
    const locale = getLocale(wx);
    const m = messagesFor(locale);
    const t = createTranslator(locale);
    const baseline = createRaceBaselineStorage(wx).load();
    const { vdot, paces } = trainingForBaseline(baseline);
    const stageTitles = { warmup: m.workoutWarmup, recovery: m.workoutRecovery, cooldown: m.workoutCooldown };
    const plans = {};
    for (const { type, stages, mainMinutes, totalMinutes } of workouts) {
      const steps = stages.map(stage => ({
        id: stage.id,
        type: stage.type,
        title: stageTitles[stage.id] || m[`training${type}`],
        duration: t('workoutMinutes', stage),
        pace: paces ? paces[stage.type] : ''
      }));
      const workIndex = stages.findIndex(stage => stage.id === 'work');
      const { count } = stages[workIndex];
      if (count > 1) {
        const length = stages[workIndex + 1]?.id === 'recovery' ? 2 : 1;
        const cycle = steps.slice(workIndex, workIndex + length);
        steps.splice(workIndex, length, { id: 'loop', title: t('workoutLoop', { count }), cycle });
      }
      const phases = timeline(stages);
      plans[type] = {
        phases,
        phaseLabel: phases.map(phase => (stageTitles[phase.kind] || m[`training${type}`]) + ' ' + t('workoutMinutes', phase)).join(', '),
        title: m[`workoutTitle${type}`],
        purpose: m[`training${type}Use`],
        mainTime: t('workoutMinutes', { minutes: mainMinutes }),
        totalTime: t('workoutMinutes', { minutes: totalMinutes }),
        steps
      };
    }
    this.setData({
      m,
      plans,
      vdot: paces ? vdot.toFixed(3) : '',
      needsBaseline: !baseline,
      rangeNote: baseline && !paces ? t('trainingRange', { min: MIN_TRAINING_VDOT, max: MAX_TRAINING_VDOT }) : ''
    });
    wx.setNavigationBarTitle({ title: m.workoutsTitle });
  },

  onSelectWorkout(event) {
    this.setData({ selected: event.currentTarget.dataset.type });
  },

  onEditBaseline() {
    wx.navigateTo({ url: '/pages/forecast/forecast?mode=baseline&from=workout' });
  }
});
