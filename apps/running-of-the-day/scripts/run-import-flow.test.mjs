import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';

// Execute the actual page, storage and drawing modules. The wx boundary is local;
// a fresh VM also reproduces DevTools' cross-realm ArrayBuffer return value.
function runtime({ companionAppId = '' } = {}) {
  const storage = new Map();
  const cache = new Map();
  let page;
  const nav = [];
  const writes = [];
  const modals = [];
  let failNextWrite = false;
  let language;
  const titles = [];
  const wx = {
    getAppBaseInfo: () => ({ language }),
    setNavigationBarTitle: ({ title }) => titles.push(title),
    getStorageSync: (key) => storage.get(key) ?? '',
    setStorageSync: (key, value) => {
      if (failNextWrite) {
        failNextWrite = false;
        throw new Error('simulated write failure');
      }
      writes.push(key);
      storage.set(key, value);
    },
    removeStorageSync: (key) => storage.delete(key),
    getStorageInfoSync: () => ({ keys: [...storage.keys()] }),
    showActionSheet: (options) => modals.push(options),
    showModal: (options) => modals.push(options),
    showToast() {},
    navigateTo: ({ url }) => nav.push(url),
    navigateBack: () => nav.push('back'),
    getFileSystemManager: () => ({
      readFile: ({ success }) => success({ data: new ArrayBuffer(8) }),
    }),
  };
  const context = vm.createContext({
    wx,
    App() {},
    Page: (options) => {
      page = options;
    },
    setTimeout,
  });
  function load(file) {
    file = path.resolve(file);
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} };
    cache.set(file, module);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const execute = vm.runInContext(`(function(require, module, exports) {${code}\n})`, context);
    execute(
      (spec) =>
        spec === '../../companion'
          ? { default: { appId: companionAppId } }
          : load(path.resolve(path.dirname(file), `${spec}.ts`)),
      module,
      module.exports,
    );
    return module.exports;
  }
  function open(file) {
    load(`miniprogram/pages/${file}/${file}.ts`);
    const instance = page;
    instance.data = JSON.parse(JSON.stringify(instance.data));
    instance.setData = (values) => {
      for (const [key, value] of Object.entries(values)) {
        const parts = key.split('.');
        let obj = instance.data;
        for (const part of parts.slice(0, -1)) obj = obj[part];
        obj[parts.at(-1)] = value;
      }
    };
    return instance;
  }
  return {
    page: open('run-edit'),
    storage,
    load,
    open,
    nav,
    writes,
    modals,
    titles,
    wx,
    setLanguage: (value) => {
      language = value;
    },
    failWrite: () => {
      failNextWrite = true;
    },
  };
}

test('DevTools 跨上下文 ArrayBuffer 可通过正常文件读取入口', async () => {
  const { page } = runtime();
  const bytes = await page.readFitFile('local.fit');
  assert.equal(bytes.byteLength, 8);
});

function importResult(dateKey) {
  return {
    dateKey,
    distanceKm: 2.47,
    durationSec: 1243,
    startedAt: '21:18',
    avgHeartRate: 133,
    totalAscentMeters: 0,
    avgCadence: 84,
    calories: 229,
    track: {
      points: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
      aspect: 1,
      sourceCount: 1241,
    },
  };
}

test('FIT 日期贯穿实际页面与 Storage：写入、手动保存及装备保存不丢轨迹', () => {
  const { page, storage, load } = runtime();
  const source = {
    run: { date: '2026-12-16', distanceKm: 10 },
    gearIds: ['source'],
    template: 'night',
  };
  storage.set('rotd:v1:day:2026-12-16', source);
  storage.set('rotd:v1:day:2026-12-09', {
    gearIds: ['target'],
    template: 'day',
    showNickname: false,
  });
  page.onLoad({ date: '2026-12-16' });
  page.data.fitSummary = importResult('2026-12-09');
  page.applyFit();
  assert.equal(page.data.dateKey, '2026-12-09');
  assert.equal(storage.get('rotd:v1:day:2026-12-09').run, undefined);
  page.save();
  const run = storage.get('rotd:v1:day:2026-12-09').run;
  assert.equal(run.date, '2026-12-09');
  assert.equal(run.track.points.length, 2);
  assert.equal(run.metrics.avgHeartRate, 133);
  assert.equal(run.metrics.totalAscentMeters, 0);
  assert.equal(storage.get('rotd:v1:day:2026-12-16'), source);
  assert.deepEqual(storage.get('rotd:v1:day:2026-12-09').gearIds, ['target']);
  page.save();
  load('miniprogram/services/storage.ts').savePosterGear('2026-12-09', ['selected']);
  assert.deepEqual(storage.get('rotd:v1:day:2026-12-09').gearIds, ['target']);
  assert.equal(storage.get('rotd:v1:day:2026-12-09').run.track.points.length, 2);
});

test('没有运动日期时保留所选日期；新文件没有轨迹时清除旧轨迹', () => {
  const { page, storage } = runtime();
  page.onLoad({ date: '2026-12-16' });
  page.data.track = importResult(null).track;
  page.data.fitSummary = { ...importResult(null), track: null };
  page.applyFit();
  assert.equal(page.data.dateKey, '2026-12-16');
  assert.equal(page.data.track, null);
  page.save();
  assert.equal(storage.get('rotd:v1:day:2026-12-16').run.track, undefined);
});

test('FIT 缺少距离时保留手填距离与温度，确认后可保存解析到的时长和轨迹', () => {
  const { page, storage } = runtime();
  page.onLoad({ date: '2026-12-16' });
  page.onDistanceInput({ detail: { value: '4.2' } });
  page.toggleMore();
  page.onTemperatureInput({ detail: { value: '-2.5' } });
  page.data.fitSummary = { ...importResult(null), distanceKm: null };
  page.applyFit();
  page.save();
  const run = storage.get('rotd:v1:day:2026-12-16').run;
  assert.equal(run.distanceKm, 4.2);
  assert.equal(run.durationSec, 1243);
  assert.equal(run.temperatureC, -2.5);
  assert.equal(run.track.points.length, 2);
});

test('旧记录默认保留前三件，显式选入的六件装备独立于历史顺序', () => {
  const { load } = runtime();
  const { getPosterGearIds, getDayEntry, saveDayEntry, savePosterGear } = load(
    'miniprogram/services/storage.ts',
  );
  const date = '2026-12-16';
  saveDayEntry(date, { gearIds: ['a', 'b', 'c', 'd', 'e'] });
  assert.deepEqual(Array.from(getPosterGearIds(getDayEntry(date))), ['a', 'b', 'c']);
  savePosterGear(date, ['e', 'd', 'a', 'f', 'b', 'c', 'g', 'b']);
  const entry = getDayEntry(date);
  assert.deepEqual(entry.gearIds, ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(Array.from(getPosterGearIds(entry)), ['e', 'd', 'a', 'f', 'b', 'c']);
});

test('海报布局独立保存，碰到已占角落会交换，旧记录使用默认布局', () => {
  const { load } = runtime();
  const { normalizePosterLayout, movePosterBlock, hasGearContent } = load(
    'miniprogram/services/poster-layout.ts',
  );
  const { getDayEntry, saveDayEntry, savePosterLayout, savePosterMetrics } = load(
    'miniprogram/services/storage.ts',
  );
  const date = '2026-12-16';
  const base = normalizePosterLayout();
  assert.equal(base.runCorner, 'top-left');
  assert.equal(base.gearCorner, 'bottom-left');
  assert.equal(base.showGearIcon, true);
  assert.equal(base.brandMode, 'logo');
  assert.equal(base.showGearName, true);
  const swapped = movePosterBlock(base, 'runCorner', 'bottom-left');
  assert.equal(swapped.runCorner, 'bottom-left');
  assert.equal(swapped.gearCorner, 'top-left');
  const hidden = { ...swapped, showGearIcon: false, showGearName: false, brandMode: 'hidden' };
  assert.equal(hasGearContent(hidden), false);
  assert.equal(hasGearContent({ ...hidden, brandMode: 'name' }), true);
  assert.notEqual(
    normalizePosterLayout({ runCorner: 'top-right', gearCorner: 'top-right' }).gearCorner,
    'top-right',
  );
  saveDayEntry(date, { gearIds: ['a'], posterGearIds: ['b'], posterMetrics: ['pace'] });
  savePosterLayout(date, hidden);
  savePosterMetrics(date, ['time']);
  const entry = getDayEntry(date);
  assert.equal(entry.posterLayout.brandMode, 'hidden');
  assert.equal(entry.posterLayout.gearCorner, 'top-left');
  assert.deepEqual(entry.posterGearIds, ['b']);
  assert.deepEqual(entry.posterMetrics, ['time']);
});

test('首页已有记录直达分享和回编时无新建流程；手填创建只需日期、距离和时长', () => {
  const { page, open, nav, load } = runtime();
  const date = '2026-12-18';
  const home = open('index');
  home.setData({ dateKey: date, hasRun: false });
  home.openEdit();
  assert.equal(nav.pop(), `/pages/run-edit/run-edit?date=${date}&mode=manual&flow=create`);
  page.onLoad({ date, mode: 'manual', flow: 'create' });
  assert.equal(page.data.showFit, false);
  assert.equal(page.data.showMore, false);
  page.onDistanceInput({ detail: { value: '5' } });
  page.onMinutesInput({ detail: { value: '30' } });
  assert.equal(page.data.paceLabel, '6\'00"');
  page.save();
  assert.equal(nav.pop(), `/pages/gear/gear?date=${date}&flow=create`);
  const storage = load('miniprogram/services/storage.ts');
  assert.equal(storage.getDayEntry(date).run.distanceKm, 5);
  assert.equal(storage.getDayEntry(date).run.temperatureC, undefined);

  home.setData({ hasRun: true });
  home.openEdit();
  assert.equal(nav.pop(), `/pages/run-edit/run-edit?date=${date}&mode=manual&flow=edit`);
  home.openPoster();
  assert.equal(nav.pop(), `/pages/poster/poster?date=${date}`);
  page.onLoad({ date, mode: 'manual', flow: 'edit' });
  assert.equal(page.data.creating, false);
  page.save();
  assert.equal(nav.pop(), 'back');
});

test('有选填值或温度校验失败时主动展开更多信息；取消不改已保存记录', () => {
  const { page, nav, load } = runtime();
  const date = '2026-12-18';
  const storage = load('miniprogram/services/storage.ts');
  storage.saveRun(date, { date, distanceKm: 5, durationSec: 1800, temperatureC: 0 });
  page.onLoad({ date, from: 'poster' });
  assert.equal(page.data.showMore, true);
  assert.equal(page.data.creating, false);
  page.toggleMore();
  assert.equal(page.data.showMore, false);
  page.toggleMore();
  page.onTemperatureInput({ detail: { value: 'oops' } });
  page.toggleMore();
  page.save();
  assert.equal(page.data.showMore, true);
  assert.ok(page.data.errors.temperature);
  page.cancel();
  assert.equal(nav.pop(), 'back');
  assert.equal(storage.getDayEntry(date).run.temperatureC, 0);
});

test('装备重新排序只改草稿，成功保存才返回；创建可跳过并传递第三步', () => {
  const { open, nav, load, storage: records } = runtime();
  const storage = load('miniprogram/services/storage.ts');
  const date = '2026-12-18';
  storage.saveDayEntry(date, {
    run: { date, distanceKm: 5, durationSec: 1800 },
    gearIds: ['a', 'b'],
    template: 'day',
    showNickname: true,
    posterLayout: { dataCorner: 'top-left', gearCorner: 'bottom-right' },
  });
  records.set('rotd:v1:gear:v2', {
    schemaVersion: 2,
    items: [
      { id: 'a', name: 'First', brand: 'Nike', category: 'shoes' },
      { id: 'b', name: 'A long model name on narrow devices', brand: 'Saucony', category: 'top' },
    ],
  });
  const gear = open('gear');
  gear.onLoad({ date, from: 'poster' });
  const tap = (dataset) => ({ currentTarget: { dataset } });
  gear.moveGear(tap({ index: 0, dir: 'up' }));
  gear.moveGear(tap({ index: 1, dir: 'down' }));
  assert.deepEqual(Array.from(gear.data.draftIds), ['a', 'b']);
  gear.moveGear(tap({ index: 1, dir: 'up' }));
  assert.deepEqual(Array.from(gear.data.draftIds), ['b', 'a']);
  gear.cancel();
  assert.equal(nav.pop(), 'back');
  assert.equal(storage.getDayEntry(date).posterGearIds, undefined);

  gear.onLoad({ date, from: 'poster' });
  gear.moveGear(tap({ index: 1, dir: 'up' }));
  gear.goNext();
  assert.equal(nav.pop(), 'back');
  assert.deepEqual(Array.from(storage.getDayEntry(date).posterGearIds), ['b', 'a']);
  assert.equal(storage.getDayEntry(date).posterLayout.gearCorner, 'bottom-right');

  gear.onLoad({ date, flow: 'create' });
  assert.equal(gear.data.creating, true);
  gear.removeGear(tap({ id: 'b' }));
  gear.skipGear();
  assert.equal(nav.pop(), `/pages/poster/poster?date=${date}&flow=create`);
  assert.deepEqual(Array.from(storage.getDayEntry(date).posterGearIds), ['b', 'a']);
  assert.deepEqual(Array.from(storage.getDayEntry(date).gearIds), ['a', 'b']);

  const newDate = '2026-12-19';
  storage.saveRun(newDate, { date: newDate, distanceKm: 4, durationSec: 1800 });
  gear.onLoad({ date: newDate, flow: 'create' });
  gear.toggleGear(tap({ id: 'a' }));
  gear.skipGear();
  assert.equal(nav.pop(), `/pages/poster/poster?date=${newDate}&flow=create`);
  assert.deepEqual(Array.from(storage.getDayEntry(newDate).posterGearIds), []);
});

test('装备分类保留八个对应值，新增装备入库；取消回编不意外改海报选择', () => {
  const { open, load } = runtime();
  const date = '2026-12-18';
  const gear = open('gear');
  const storage = load('miniprogram/services/storage.ts');
  gear.onLoad({ date, from: 'poster' });
  const options = Array.from(gear.data.categories, ({ value }) => value);
  assert.deepEqual(options, [
    'shoes',
    'top',
    'bottom',
    'watch',
    'hat',
    'glasses',
    'socks',
    'other',
  ]);
  for (const value of options) {
    gear.onCategoryTap({ currentTarget: { dataset: { value } } });
    assert.equal(gear.data.newCategory, value);
  }
  gear.onNameInput({ detail: { value: '护腕' } });
  gear.onBrandChange({ detail: { value: '示例品牌' } });
  gear.submitAdd();
  assert.equal(storage.getGearLibrary()[0].category, 'other');
  assert.equal(gear.data.selected.length, 1);
  gear.cancel();
  assert.equal(storage.getDayEntry(date).posterGearIds, undefined);
});

test('全新启动不生成示例跑步或装备；空装备库有可点的添加入口', () => {
  const { open, load, writes } = runtime();
  load('miniprogram/app.ts');
  const home = open('index');
  home.onShow();
  const manage = open('gear-manage');
  manage.onShow();
  const gear = open('gear');
  gear.onLoad({ date: '2026-12-18', flow: 'create' });
  assert.equal(home.data.hasRun, false);
  assert.equal(manage.data.total, 0);
  assert.equal(gear.data.groups.length, 0);
  assert.deepEqual(writes, []);
  assert.match(
    fs.readFileSync('miniprogram/pages/gear-manage/gear-manage.wxml', 'utf8'),
    /manage__empty-add" bindtap="openAdd"/,
  );
  assert.match(
    fs.readFileSync('miniprogram/pages/gear/gear.wxml', 'utf8'),
    /library__empty-add" bindtap="toggleAddForm"/,
  );
  manage.openAdd();
  assert.equal(manage.data.showForm, true);
});

test('取消永久删除不写入；确认只写装备库一次并过滤历史装备引用', () => {
  const { load, open, writes, modals, storage: records } = runtime();
  const storage = load('miniprogram/services/storage.ts');
  const deleted = storage.addGear({ name: 'Sample shoes', brand: 'Nike', category: 'shoes' });
  const kept = storage.addGear({ name: 'Sample watch', brand: 'COROS', category: 'watch' });
  assert.notEqual(deleted.id, kept.id);
  const activeDate = '2026-12-18';
  const oldDate = '2026-12-17';
  storage.saveRun(activeDate, { date: activeDate, distanceKm: 5, durationSec: 1800 });
  storage.saveGearSelection(activeDate, [deleted.id, kept.id]);
  storage.savePosterGear(activeDate, [kept.id, deleted.id]);
  storage.saveGearSelection(oldDate, [deleted.id]);
  const dayKey = `rotd:v1:day:${activeDate}`;
  const rawDay = JSON.stringify(records.get(dayKey));
  const manage = open('gear-manage');
  manage.onShow();
  const tap = { currentTarget: { dataset: { id: deleted.id } } };
  const priorWrites = writes.length;
  manage.openMore(tap);
  modals.shift().success({ tapIndex: 2 });
  assert.equal(modals[0].title, '永久删除这件装备？');
  assert.match(modals[0].content, /重新导出.*已保存的图片不变/);
  modals.shift().success({ confirm: false });
  assert.equal(writes.length, priorWrites);
  assert.equal(manage.data.total, 2);

  manage.confirmDelete(tap);
  modals.shift().success({ confirm: true });
  assert.deepEqual(writes.slice(priorWrites), ['rotd:v1:gear:v2']);
  assert.equal(manage.data.total, 1);
  assert.equal(storage.findGear(deleted.id), undefined);
  assert.equal(JSON.stringify(records.get(dayKey)), rawDay);
  const filtered = storage.getDayEntry(activeDate);
  assert.equal(filtered.run.distanceKm, 5);
  assert.deepEqual(Array.from(filtered.gearIds), [kept.id]);
  assert.deepEqual(Array.from(filtered.posterGearIds), [kept.id]);
  assert.deepEqual(Array.from(storage.getDayEntry(oldDate).gearIds), []);

  storage.saveDayEntry(activeDate, { ...filtered, posterGearIds: [deleted.id, kept.id] });
  assert.deepEqual(Array.from(records.get(dayKey).posterGearIds), [kept.id]);
  storage.archiveGear(kept.id);
  storage.restoreGear(kept.id);
  assert.deepEqual(Array.from(records.get('rotd:v1:gear:v2').deletedIds), [deleted.id]);
});

test('写入失败时永久删除不会改变装备或历史引用；旧库可用一次写入删除', () => {
  const { load, storage: records, writes, failWrite } = runtime();
  const storage = load('miniprogram/services/storage.ts');
  const date = '2026-12-18';
  records.set('rotd:v1:gear', [{ id: 'legacy', name: '旧装备', brand: 'Nike', category: 'shoes' }]);
  storage.saveGearSelection(date, ['legacy']);
  const priorWrites = writes.length;
  failWrite();
  assert.equal(storage.permanentlyDeleteGear('legacy'), false);
  assert.equal(writes.length, priorWrites);
  assert.deepEqual(Array.from(storage.getDayEntry(date).gearIds), ['legacy']);
  assert.equal(records.get('rotd:v1:gear:v2'), undefined);

  assert.equal(storage.permanentlyDeleteGear('legacy'), true);
  assert.deepEqual(writes.slice(priorWrites), ['rotd:v1:gear:v2']);
  assert.equal(storage.getGearLibrary().length, 0);
  assert.equal(storage.getDayEntry(date).gearIds.length, 0);
});

test('手动清除旧示例不会删除真实跑步和用户装备', () => {
  const { load, storage: records } = runtime();
  const storage = load('miniprogram/services/storage.ts');
  const date = '2026-12-18';
  records.set('rotd:v1:gear', [
    { id: 'gear-vaporfly', name: '旧示例', brand: 'Nike', category: 'shoes' },
    { id: 'own', name: '自己的鞋', brand: 'Nike', category: 'shoes' },
  ]);
  storage.saveRun(date, { date, distanceKm: 5, durationSec: 1800 });
  storage.saveGearSelection(date, ['gear-vaporfly', 'own']);
  storage.clearDemoData(date);
  assert.equal(storage.getDayEntry(date).run.distanceKm, 5);
  assert.deepEqual(Array.from(storage.getDayEntry(date).gearIds), ['own']);
  assert.deepEqual(
    Array.from(storage.getGearLibrary(), (item) => item.id),
    ['own'],
  );
});

test('分享图可单独选择 FIT 心率和爬升；旧记录缺少字段时不伪造数据', () => {
  const { load } = runtime();
  const { buildPosterData } = load('miniprogram/services/poster.ts');
  const run = { date: '2026-12-17', distanceKm: 5, durationSec: 1575 };
  const entry = { run, gearIds: [], posterMetrics: ['heartRate', 'ascent'] };
  const noFit = buildPosterData(entry, []);
  assert.equal(noFit.metrics.length, 0);
  assert.equal(noFit.options.find(({ key }) => key === 'ascent').missingLabel, '无数据');
  run.metrics = { avgHeartRate: 152 };
  assert.deepEqual(
    Array.from(buildPosterData(entry, []).metrics, ({ key }) => key),
    ['heartRate'],
  );
  run.metrics.totalAscentMeters = 0;
  assert.deepEqual(
    Array.from(buildPosterData(entry, []).metrics, ({ value }) => value),
    ['152', '0'],
  );
  assert.deepEqual(
    Array.from(
      buildPosterData({ ...entry, posterMetrics: undefined }, []).metrics,
      ({ key }) => key,
    ),
    ['time', 'pace'],
  );
});

test('首页 FIT 帮助可关闭或直接导入，编辑页仍提供原生说明', () => {
  const { page, modals, open, nav, writes } = runtime();
  const home = open('index');
  home.onShow();
  home.openFitGuide();
  assert.equal(home.data.showFitGuide, true);
  home.closeFitGuide();
  assert.equal(home.data.showFitGuide, false);
  assert.equal(writes.length, 0);
  home.openFitGuide();
  home.importFit();
  assert.equal(home.data.showFitGuide, false);
  assert.match(nav[0], /mode=import&flow=create/);
  assert.equal(writes.length, 0);

  page.toggleFit();
  page.openFitGuide();
  assert.equal(modals.length, 1);
  assert.match(modals[0].content, /运动 App.*导出.*FIT/);
  assert.match(modals[0].content, /文件传输助手/);

  const markup = fs.readFileSync('miniprogram/pages/index/index.wxml', 'utf8');
  const { zh, en } = runtime().load('miniprogram/i18n/messages.ts');
  assert.match(markup, /m\.fitGuideStep1/);
  assert.match(markup, /m\.fitGuideStep2/);
  assert.match(markup, /m\.fitGuidePrivacy/);
  assert.match(zh.fitGuideStep1, /运动 App.*导出为 FIT/);
  assert.match(zh.fitGuideStep2, /文件传输助手/);
  assert.match(en.fitGuidePrivacy, /not uploaded/);
});

test('首页轨迹只用已保存的归一化数据；显示几何保持比例', () => {
  const { load, open, storage } = runtime();
  const { trackVisualGeometry } = load('miniprogram/utils/track-visual.ts');
  const home = open('index');
  const date = '2026-12-16';
  const key = 'rotd:v1:day:' + date;
  const run = { date, distanceKm: 4.2, durationSec: 1243 };
  storage.set(key, { run });
  home.loadDay(date);
  assert.equal(home.data.route, null);
  storage.set(key, { run: { ...run, track: importResult(null).track } });
  home.loadDay(date);
  const geo = trackVisualGeometry(home.data.route);
  assert.ok(geo);
  const projectionRatio = ((geo.end.left - geo.start.left) * 2) / (geo.end.top - geo.start.top);
  assert.ok(Math.abs(projectionRatio - 1) < 1e-8);
  assert.equal(trackVisualGeometry(null), null);
  assert.equal(
    trackVisualGeometry({
      points: [
        { x: 0, y: 0 },
        { x: Infinity, y: 1 },
      ],
    }),
    null,
  );
});

test('归档取消、确认及重启后恢复不改变历史记录与海报布局', () => {
  const first = runtime();
  const store = first.load('miniprogram/services/storage.ts');
  const item = store.addGear({
    name: 'Daily Trainer — Long Model 2026',
    brand: 'Demo',
    category: 'shoes',
  });
  const date = '2026-12-09';
  store.saveRun(date, { date, distanceKm: 5, durationSec: 1500 });
  store.saveGearSelection(date, [item.id]);
  store.savePosterLayout(date, { ...store.getDayEntry(date).posterLayout, runCorner: 'top-right' });
  const day = JSON.stringify(store.getDayEntry(date));
  const manage = first.open('gear-manage');
  manage.onShow();
  const tap = { currentTarget: { dataset: { id: item.id } } };
  manage.openMore(tap);
  const menu = first.modals.shift();
  assert.deepEqual(Array.from(menu.itemList), ['编辑', '归档', '删除']);
  menu.success({ tapIndex: 1 });
  first.modals.shift().success({ confirm: false });
  assert.equal(manage.data.archivedCount, 0);
  manage.confirmArchive(tap);
  first.modals.shift().success({ confirm: true });
  assert.equal(manage.data.archivedCount, 1);

  const fresh = runtime();
  for (const [key, value] of first.storage)
    fresh.storage.set(key, JSON.parse(JSON.stringify(value)));
  const library = fresh.open('gear-manage');
  library.onShow();
  assert.equal(library.data.archivedItems[0].id, item.id);
  library.restoreItem(tap);
  assert.equal(library.data.total, 1);
  assert.equal(library.data.archivedCount, 0);
  const restored = fresh.load('miniprogram/services/storage.ts').getDayEntry(date);
  assert.equal(restored.posterLayout.runCorner, 'top-right');
  assert.equal(JSON.stringify(restored), day);
});

test('取消 FIT 跨日期覆盖后保留目标日记录和装备', () => {
  const { page, storage, modals, nav } = runtime();
  const key = 'rotd:v1:day:2026-12-09';
  const saved = { run: { date: '2026-12-09', distanceKm: 5, durationSec: 1500 }, gearIds: ['a'] };
  storage.set(key, JSON.parse(JSON.stringify(saved)));
  page.onLoad({ date: '2026-12-16' });
  page.data.fitSummary = importResult('2026-12-09');
  page.applyFit();
  page.save();
  const modal = modals.shift();
  modal.success({ confirm: false });
  modal.complete();
  assert.equal(page.data.saving, false);
  assert.deepEqual(storage.get(key), saved);
  assert.deepEqual(nav, []);
});

test('ROTD 跟随微信语言打开和返回页面，未知语言回退中文，不写语言偏好', () => {
  const { setLanguage, open, page, load, modals, titles, writes } = runtime();
  const { normalizeLocale } = load('miniprogram/i18n/index.ts');
  for (const language of ['en', 'en-US', 'en_GB', 'EN-au'])
    assert.equal(normalizeLocale(language), 'en');
  for (const language of ['zh_CN', 'zh-Hant', 'fr', '', undefined])
    assert.equal(normalizeLocale(language), 'zh');

  const home = open('index');
  setLanguage('en_GB');
  home.onShow();
  assert.equal(home.data.locale, 'en');
  assert.equal(home.data.m.manualEntry, 'Enter manually');
  assert.match(home.data.dateCn, /^[A-Za-z]{3} \d{1,2} [A-Za-z]{3}$/);
  page.onLoad({ date: '2026-12-17' });
  page.onShow();
  assert.equal(titles.at(-1), 'Run record');
  assert.equal(page.data.m.categoryNames.shoes, 'Shoes');
  page.toggleFit();
  page.openFitGuide();
  assert.match(modals.at(-1).content, /File Transfer chat/);
  page.save();
  assert.match(page.data.errors.distance, /0.01 to 100 km/);

  setLanguage('fr');
  home.onShow();
  page.onShow();
  assert.equal(home.data.locale, 'zh');
  assert.equal(home.data.m.manualEntry, '手动录入');
  assert.match(home.data.dateCn, /月.*日/);
  assert.equal(titles.at(-1), '跑步记录');
  assert.match(page.data.errors.distance, /请输入 0.01/);
  assert.equal(writes.length, 0);
});

test('自动语言只改变分享编辑控件，海报数据和现有英文生成署名保持独立', () => {
  const { setLanguage, load } = runtime();
  const { buildPosterData } = load('miniprogram/services/poster.ts');
  const { localeUi } = load('miniprogram/i18n/index.ts');
  const entry = {
    run: {
      date: '2026-12-17',
      distanceKm: 5,
      durationSec: 1582,
      feeling: 2,
      metrics: { avgHeartRate: 148, totalAscentMeters: 15 },
    },
    gearIds: [],
    posterMetrics: ['time', 'feeling', 'heartRate', 'ascent'],
  };
  setLanguage('zh-CN');
  const original = JSON.stringify(buildPosterData(entry, []));
  assert.equal(localeUi().m.metric.heartRate, '平均心率');
  setLanguage('en');
  assert.equal(localeUi().m.metric.heartRate, 'Avg. HR');
  assert.equal(JSON.stringify(buildPosterData(entry, [])), original);
  assert.deepEqual(
    JSON.parse(original).metrics.map(({ value }) => value),
    ['26:22', '舒适', '148', '15'],
  );
  assert.match(
    fs.readFileSync('miniprogram/services/poster-canvas.ts', 'utf8'),
    /Generated by Running OTD/,
  );
});

test('首页配速入口只在配置后跳转，不带记录，取消静默且可重试', () => {
  const missing = runtime();
  const unconfigured = missing.open('index');
  missing.wx.navigateToMiniProgram = () => assert.fail('未配置时不得请求跳转');
  unconfigured.openPace();
  assert.equal(unconfigured.data.canOpenPace, false);

  const appId = 'wx0000000000000001';
  const { open, wx, writes } = runtime({ companionAppId: appId });
  const home = open('index');
  const calls = [];
  const toasts = [];
  wx.navigateToMiniProgram = (options) => calls.push(options);
  wx.showToast = ({ title }) => toasts.push(title);
  wx.getAccountInfoSync = () => ({ miniProgram: { envVersion: 'trial' } });
  assert.equal(home.data.canOpenPace, true);
  assert.equal(calls.length, 0);
  home.openPace();
  home.openPace();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].appId, appId);
  assert.equal(calls[0].path, 'pages/index/index');
  assert.equal(calls[0].envVersion, 'trial');
  assert.ok(!Object.hasOwn(calls[0], 'extraData'));
  calls[0].fail({ errMsg: 'navigateToMiniProgram:fail cancel' });
  calls[0].complete();
  assert.equal(toasts.length, 0);
  wx.getAccountInfoSync = () => ({ miniProgram: { envVersion: 'release' } });
  home.openPace();
  assert.equal(calls[1].envVersion, 'release');
  calls[1].fail({ errMsg: 'navigateToMiniProgram:fail system error' });
  calls[1].complete();
  assert.deepEqual(toasts, [home.data.m.openPaceError]);
  assert.equal(home.data.openingPace, false);
  assert.deepEqual(writes, []);
});

test('首页转发只公开首页与固定品牌封面，文案随微信语言', () => {
  const { open, wx, setLanguage, writes } = runtime();
  const menus = [];
  wx.showShareMenu = (options) => menus.push(JSON.stringify(options));
  const home = open('index');
  home.onShow();
  const payload = () => JSON.parse(JSON.stringify(home.onShareAppMessage()));
  const expected = {
    title: 'Running Of The day，跑者自己的 OOTD。',
    path: '/pages/index/index',
    imageUrl: '/assets/ui/home-share.png',
  };
  assert.deepEqual(payload(), expected);
  home.setData({ hasRun: true, distance: '10.24', duration: '51:36', dateKey: '2026-12-19' });
  assert.deepEqual(payload(), expected);
  setLanguage('en_US');
  home.onShow();
  assert.deepEqual(payload(), { ...expected, title: 'Running Of The day, the runner’s OOTD.' });
  assert.deepEqual(menus, Array(2).fill('{"menus":["shareAppMessage"]}'));
  assert.deepEqual(writes, []);
  const png = fs.readFileSync('miniprogram' + expected.imageUrl);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [600, 480]);
  const config = JSON.parse(fs.readFileSync('project.config.json', 'utf8'));
  assert.ok(
    config.packOptions.include.some(
      ({ type, value }) => type === 'file' && '/' + value === expected.imageUrl,
    ),
  );
});

test('手动录入连续反向只切换对应区，保留选填值和错误，读取期间不收起', () => {
  const { page, nav } = runtime();
  page.onLoad({ date: '2026-12-09', mode: 'manual', flow: 'create' });
  page.toggleMore();
  page.onTemperatureInput({ detail: { value: '18' } });
  page.onFeelingTap({ currentTarget: { dataset: { value: 1 } } });
  page.toggleMore();
  for (let i = 0; i < 12; i++) {
    page.toggleFit();
    assert.equal(page.data.showFit, i % 2 === 0);
    assert.equal(page.data.showMore, false);
    assert.equal(page.data.fitBusy, false);
  }
  for (let i = 0; i < 12; i++) {
    page.toggleMore();
    assert.equal(page.data.showMore, i % 2 === 0);
    assert.equal(page.data.showFit, false);
  }
  assert.equal(page.data.temperatureInput, '18');
  assert.equal(page.data.feeling, 1);
  assert.equal(nav.length, 0);
  page.setData({ showFit: true, fitBusy: true });
  page.toggleFit();
  assert.equal(page.data.showFit, true);
  page.setData({ fitBusy: false, fitError: 'invalid' });
  page.toggleFit();
  assert.equal(page.data.showFit, false);
  page.toggleFit();
  assert.equal(page.data.fitError, 'invalid');
});

test('折叠后迟到的控件事件不能打开文件、帮助或改写摘要', () => {
  const { page, modals } = runtime();
  page.onLoad({ date: '2026-12-09', mode: 'manual' });
  let imports = 0;
  page.parseFitFile = () => imports++;
  page.toggleFit();
  page.importFit();
  page.toggleFit();
  page.importFit();
  page.openFitGuide();
  assert.equal(imports, 1);
  assert.equal(modals.length, 0);
  page.toggleMore();
  page.onTemperatureInput({ detail: { value: '18' } });
  page.toggleMore();
  page.onTemperatureInput({ detail: { value: '19' } });
  page.onFeelingTap({ currentTarget: { dataset: { value: 2 } } });
  assert.equal(page.data.temperatureInput, '18');
  assert.equal(page.data.feeling, null);
});
