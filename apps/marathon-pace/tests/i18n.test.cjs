const assert = require('node:assert/strict');
const test = require('node:test');
const { getLocale, createTranslator, messagesFor } = require('../miniprogram/i18n/index');
const { calculate, parseDistance } = require('../miniprogram/utils/pace');
const { racePerformance, equivalentTime } = require('../miniprogram/utils/forecast');
const { createPaceImage } = require('../miniprogram/utils/pace-card');

test('language catalogs have the same message keys and interpolation parameters', () => {
  const chinese = messagesFor('zh-CN');
  const english = messagesFor('en');
  assert.deepEqual(Object.keys(english).sort(), Object.keys(chinese).sort());
  const variables = message => Array.from(message.matchAll(/\{(\w+)\}/g), match => match[1]).sort();
  for (const key of Object.keys(chinese)) {
    assert.deepEqual(variables(english[key]), variables(chinese[key]), key);
  }
});

test('uses the current WeChat locale on each call', () => {
  let language = 'zh_HK';
  const api = {
    getAppBaseInfo: () => ({ language }),
    getStorageSync: () => { throw new Error('Locale must come from WeChat'); }
  };
  assert.equal(getLocale(api), 'zh-CN');
  language = 'zh-Hans';
  assert.equal(getLocale(api), 'zh-CN');
  language = 'en_GB';
  assert.equal(getLocale(api), 'en');
  language = 'EN-us';
  assert.equal(getLocale(api), 'en');
  language = 'fr-FR';
  assert.equal(getLocale(api), 'zh-CN');
  language = null;
  assert.equal(getLocale(api), 'zh-CN');
  assert.equal(getLocale({}), 'zh-CN');
});

test('all four pages follow the changed WeChat locale on return without rewriting the plan', () => {
  const mockTitles = [];
  let language = 'en_US';
  global.wx = {
    getAppBaseInfo: () => ({ language }),
    getStorageSync: () => undefined,
    setStorageSync: () => { throw new Error('Locale change may not persist a plan or a locale'); },
    setNavigationBarTitle: ({ title }) => mockTitles.push(title),
    onAppShow() {},
    showShareMenu() {}
  };
  try {
    for (const [pageName, titleKey] of [
      ['index', 'appTitle'], ['forecast', 'forecastTitle'], ['training', 'trainingTitle'], ['workouts', 'workoutsTitle']
    ]) {
      let instance;
      language = 'en_US';
      global.Page = definition => {
        instance = { ...definition, data: structuredClone(definition.data),
          setData(patch, done) { Object.assign(this.data, patch); done?.(); } };
      };
      require(`../miniprogram/pages/${pageName}/${pageName}.js`);
      instance.onLoad?.();
      instance.onShow();
      assert.equal(instance.data.m[titleKey], messagesFor('en')[titleKey]);
      assert.equal(mockTitles.at(-1), messagesFor('en')[titleKey]);
      if (pageName === 'index') assert.equal(instance.data.m.heroHeading, 'Run your pace.');
      language = 'zh-TW';
      instance.onShow();
      assert.equal(instance.data.m[titleKey], messagesFor('zh-CN')[titleKey]);
      assert.equal(mockTitles.at(-1), messagesFor('zh-CN')[titleKey]);
      if (pageName === 'index') assert.equal(instance.data.m.heroHeading, '跑出你的节奏');
    }
  } finally {
    delete global.Page;
    delete global.wx;
  }
});

test('English forecast errors and exported images use the current language', () => {
  const t = createTranslator('en');
  assert.equal(parseDistance('12.', t).error, 'Enter a distance with up to 4 decimal places');
  assert.match(racePerformance(10, 0, t).error, /^Past race time/);
  assert.match(equivalentTime(racePerformance(10, 3000), 1000, t).error, /^Equivalent time/);
  const result = calculate({ distance: 42.195, targetValue: [4, 0, 0], startValue: [23, 50, 0] }, t);
  const card = createPaceImage(result, { kind: 'card', startText: '23:50:00', t });
  const band = createPaceImage(result, { kind: 'band', t });
  assert.ok(card.labels.some(label => label.text === 'Pace card'));
  assert.ok(card.labels.some(label => label.text === '03:50:00 +1d'));
  assert.ok(band.labels.some(label => label.text === 'Halfway'));
  assert.ok(band.labels.some(label => label.text === 'Finish'));
  assert.doesNotMatch([...card.labels, ...band.labels].map(label => label.text).join(' '), /\p{Script=Han}/u);
});
