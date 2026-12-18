import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (app, file) =>
  readFileSync(new URL('../apps/' + app + '/miniprogram/' + file, import.meta.url), 'utf8');

function vars(css) {
  return Object.fromEntries(
    Array.from((css || '').matchAll(/--([\w-]+):\s*([^;]+);/g), ([, name, value]) => [
      name,
      value.trim(),
    ]),
  );
}

function palette(css) {
  return {
    light: vars(css.match(/(?:^|\n)page\s*\{([^}]+)\}/)?.[1]),
    dark: vars(css.match(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*page\s*\{([^}]+)\}/)?.[1]),
  };
}

function luminance(hex) {
  assert.match(hex, /^#(?:[a-f\d]{3}|[a-f\d]{6})$/i);
  const rgb = hex.length === 4 ? Array.from(hex.slice(1), (digit) => digit.repeat(2)) : hex.slice(1).match(/../g);
  return rgb
    .map((value) => Number.parseInt(value, 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
}

function contrast(fg, bg) {
  const pair = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (pair[0] + 0.05) / (pair[1] + 0.05);
}

const apps = {
  'running-of-the-day': {
    background: 'paper',
    pairs: [
      ['ink', 'paper'], ['secondary', 'surface'], ['muted', 'surface'], ['on-sun', 'sun-fill'],
      ['on-sun', 'sun-deep'], ['ink-soft', 'sun-subtle'], ['sun', 'paper'], ['danger', 'paper'],
    ],
    shape: [['control-line', 'paper']],
    // Night selected/edge roles use alpha and are checked separately in rendered QA.
    night: [['ink', 'paper'], ['muted', 'surface'], ['on-sun', 'sun-fill'], ['danger', 'paper']],
  },
  'marathon-pace': {
    background: 'page',
    pairs: [
      ['ink', 'page'], ['muted', 'control'], ['hint', 'control'], ['on-accent', 'action'],
      ['on-accent', 'pressed'], ['selected-ink', 'selected'], ['accent', 'page'], ['error-ink', 'page'],
      ['disabled-ink', 'control'],
    ],
    shape: [['edge', 'page'], ['axis', 'page']],
    night: [['ink', 'page'], ['muted', 'control'], ['on-accent', 'action'], ['error-ink', 'page']],
  },
};

for (const [app, config] of Object.entries(apps)) {
  test(app + ' 原生窗口跟随主题、页面配色一致，核心角色保持对比', () => {
    const appJson = JSON.parse(read(app, 'app.json'));
    assert.equal(appJson.darkmode, true);
    const native = JSON.parse(read(app, appJson.themeLocation));
    assert.deepEqual(Object.keys(native).sort(), ['dark', 'light']);
    const source = palette(read(app, 'app.wxss'));
    const generated = palette(read(app, 'styles/generated/design-tokens.wxss'));
    for (const mode of ['light', 'dark']) {
      const roles = { ...generated.light, ...source.light, ...(mode === 'dark' ? { ...generated.dark, ...source.dark } : {}) };
      assert.equal(roles.ink, mode === 'light' ? '#172218' : '#f8fafc');
      assert.equal(roles[config.background], mode === 'light' ? '#fcfdf6' : '#04111b');
      const resolveNative = (key) => {
        const ref = appJson.window[key];
        assert.match(ref, /^@\w+$/);
        return native[mode][ref.slice(1)];
      };
      assert.equal(resolveNative('navigationBarTextStyle'), mode === 'light' ? 'black' : 'white');
      assert.equal(resolveNative('navigationBarBackgroundColor'), roles[config.background]);
      assert.equal(resolveNative('backgroundColor'), roles[config.background]);
      const pairings = mode === 'light' ? config.pairs : config.night;
      for (const [fg, bg] of pairings) {
        const score = contrast(roles[fg], roles[bg]);
        assert.ok(score >= 4.5, `${mode} ${fg}/${bg} is ${score.toFixed(2)}:1`);
      }
      if (mode === 'light') {
        for (const [fg, bg] of config.shape) {
          const score = contrast(roles[fg], roles[bg]);
          assert.ok(score >= 3, `${fg}/${bg} is ${score.toFixed(2)}:1`);
        }
      }
    }
  });
}

test('配速首页与 ROTD 使用同一波浪，独立原生包不跨应用读取', () => {
  assert.equal(
    read('marathon-pace', 'assets/home-contours.svg'),
    read('running-of-the-day', 'assets/ui/contours.svg'),
  );
});

test('secondary pages share a mirrored back and brand home capsule', () => {
  let shared;
  for (const [app, tag] of [['running-of-the-day', 'rotd-nav'], ['marathon-pace', 'pace-nav']]) {
    const base = 'components/' + tag + '/' + tag;
    for (const page of JSON.parse(read(app, 'app.json')).pages.slice(1)) {
      const config = JSON.parse(read(app, page + '.json'));
      assert.equal(config.navigationStyle, 'custom');
      assert.equal(config.usingComponents[tag], '/' + base);
      assert.ok(read(app, page + '.wxml').includes('<' + tag + ' '));
    }
    const master = read(app, '../docs/branding/app-icon.svg');
    const mark = read(app, 'components/' + tag + '/home-mark.svg');
    const paths = svg => Array.from(svg.matchAll(/<path[^>]* d="([^"]+)"/g), match => match[1]);
    assert.ok(paths(master).length > 0);
    assert.deepEqual(paths(mark), paths(master));
    const markup = read(app, base + '.wxml');
    assert.match(markup, /bindtap="goBack"[\s\S]*bindtap="goHome"[\s\S]*home-mark.svg/);
    const css = read(app, base + '.wxss');
    assert.equal(css, shared ?? css);
    shared = css;
  }
});
