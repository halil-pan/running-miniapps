import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';

// Execute the actual page, storage and drawing modules. The wx boundary is local;
// a fresh VM also reproduces DevTools' cross-realm ArrayBuffer return value.
function runtime() {
  const storage = new Map();
  const cache = new Map();
  let page;
  const wx = {
    getStorageSync: (key) => storage.get(key) ?? '',
    setStorageSync: (key, value) => storage.set(key, value),
    showToast() {},
    navigateTo() {},
    getFileSystemManager: () => ({
      readFile: ({ success }) => success({ data: new ArrayBuffer(8) }),
    }),
  };
  const context = vm.createContext({
    wx,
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
    execute((spec) => load(path.resolve(path.dirname(file), `${spec}.ts`)), module, module.exports);
    return module.exports;
  }
  load('miniprogram/pages/run-edit/run-edit.ts');
  page.data = JSON.parse(JSON.stringify(page.data));
  page.setData = (values) => {
    for (const [key, value] of Object.entries(values)) {
      const parts = key.split('.');
      let obj = page.data;
      for (const part of parts.slice(0, -1)) obj = obj[part];
      obj[parts.at(-1)] = value;
    }
  };
  return { page, storage, load };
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
