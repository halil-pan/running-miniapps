import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';

function setup() {
  const records = new Map();
  const events = [];
  const cache = new Map();
  let definition;
  let metrics = { scale: 1, width: 320 };
  const wx = {
    getStorageSync: (key) => records.get(key) ?? '',
    setStorageSync: (key, value) => records.set(key, value),
    getAppBaseInfo: () => ({ fontSizeScaleFactor: metrics.scale }),
    getWindowInfo: () => ({ windowWidth: metrics.width }),
    navigateBack: () => events.push('back'),
    navigateTo: ({ url }) => events.push(url),
    showToast: () => {},
    hideKeyboard: () => events.push('keyboard-hidden'),
  };
  const context = vm.createContext({
    wx,
    Page: (value) => {
      definition = value;
    },
    Component: (value) => {
      definition = value;
    },
  });
  function load(file) {
    file = path.resolve(file);
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} };
    cache.set(file, module);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const run = vm.runInContext(`(function(require, module, exports) {${code}\n})`, context);
    run((id) => load(path.resolve(path.dirname(file), `${id}.ts`)), module, module.exports);
    return module.exports;
  }
  function open(file) {
    load(`miniprogram/${file}.ts`);
    const value = definition;
    const view = {
      ...value,
      ...(value.methods || {}),
      data: JSON.parse(JSON.stringify(value.data)),
    };
    view.setData = (fields) => Object.assign(view.data, fields);
    view.triggerEvent = (name, detail) => events.push([`emit:${name}`, detail.value]);
    return view;
  }
  return {
    open,
    storage: load('miniprogram/services/storage.ts'),
    events,
    metrics: (value) => {
      metrics = value;
    },
  };
}

const tap = (dataset) => ({ currentTarget: { dataset } });

test('回编选择、隐藏、完成、原生返回分离：隐藏不提交草稿，不改历史日', () => {
  const { open, storage, events } = setup();
  const shoes = storage.addGear({ name: 'Endorphin Speed', brand: 'Saucony', category: 'shoes' });
  const cap = storage.addGear({ name: 'Ciele cap', brand: 'Ciele', category: 'hat' });
  const date = '2026-12-31';
  const historyDate = '2026-12-30';
  storage.saveRun(date, { date, distanceKm: 5, durationSec: 1800 });
  storage.savePosterGear(date, [shoes.id, cap.id]);
  storage.savePosterGear(historyDate, [cap.id]);
  const gear = open('pages/gear/gear');
  gear.onLoad({ date, from: 'poster' });
  gear.removeGear(tap({ id: cap.id }));
  gear.hideGear();
  const hidden = storage.getDayEntry(date);
  assert.equal(hidden.hidePosterGear, true);
  assert.deepEqual(Array.from(hidden.posterGearIds), [shoes.id, cap.id]);
  assert.equal(storage.getDayEntry(historyDate).hidePosterGear, undefined);
  assert.deepEqual(Array.from(storage.getDayEntry(historyDate).posterGearIds), [cap.id]);
  assert.equal(events.pop(), 'back');

  gear.onLoad({ date, from: 'poster' });
  gear.moveGear(tap({ index: 1, dir: 'up' }));
  gear.cancel();
  assert.deepEqual(Array.from(storage.getDayEntry(date).posterGearIds), [shoes.id, cap.id]);
  assert.equal(storage.getDayEntry(date).hidePosterGear, true);
  gear.goNext();
  assert.equal(storage.getDayEntry(date).hidePosterGear, false);
  assert.deepEqual(Array.from(storage.getDayEntry(date).posterGearIds), [cap.id, shoes.id]);
});

test('320 / 375 / 430px 默认同排，大字号主操作在前，底部按行高留位', () => {
  const { open, metrics } = setup();
  const gear = open('pages/gear/gear');
  for (const width of [320, 375, 430]) {
    metrics({ width, scale: 1 });
    gear.onResize();
    assert.equal(gear.data.dockStacked, false);
    assert.equal(gear.data.dockPadding, 80);
  }
  metrics({ width: 320, scale: 1.8 });
  gear.onResize();
  assert.equal(gear.data.dockStacked, true);
  assert.equal(gear.data.dockFont, 27);
  assert.ok(gear.data.dockPadding >= 140);
  const wxml = fs.readFileSync('miniprogram/pages/gear/gear.wxml', 'utf8');
  assert.ok(wxml.indexOf('gear-actions__primary') < wxml.indexOf('gear-actions__secondary'));
  assert.match(wxml, /selectedCount > 1/);
  assert.match(wxml, /m\.removeFromPoster/);
});

test('品牌整行开合与全部列表、搜索无结果、自定义、清除互相独立', () => {
  const { open, events } = setup();
  const picker = open('components/brand-picker/brand-picker');
  picker.toggle();
  assert.equal(picker.data.open, true);
  picker.showAll();
  assert.equal(picker.data.open, true);
  assert.equal(picker.data.options.length, picker.data.brandCount);
  picker.onQuery({ detail: { value: '完全虚构测试品牌-123' } });
  assert.equal(picker.data.options.length, 0);
  assert.equal(picker.data.custom, '完全虚构测试品牌-123');
  picker.pick(tap({ name: picker.data.custom }));
  assert.equal(picker.data.open, false);
  assert.deepEqual(events.shift(), ['emit:change', '完全虚构测试品牌-123']);
  assert.equal(events.shift(), 'keyboard-hidden');
  picker.toggle();
  picker.clear();
  assert.deepEqual(events.shift(), ['emit:change', '']);
  assert.equal(picker.data.open, false);
  const wxml = fs.readFileSync('miniprogram/components/brand-picker/brand-picker.wxml', 'utf8');
  assert.equal((wxml.match(/bindtap="toggle"/g) ?? []).length, 1);
  assert.match(wxml, /m\.collapseBrands/);
  assert.match(wxml, /name="chevron-down"/);
});
