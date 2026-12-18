const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { messagesFor } = require('../miniprogram/i18n');
const { light, dark } = require('../miniprogram/theme.json');
const app = require('../miniprogram/app.json');
const read = file => fs.readFileSync(path.join(__dirname, '../miniprogram', file), 'utf8');

const css = read('app.wxss');
const variables = style => Object.fromEntries([...style.matchAll(/--([\w-]+):\s*([^;]+);/g)]
  .map(([, role, value]) => [role, value.trim()]));
const lightRoles = variables(css.split('@media (prefers-color-scheme:dark)')[0]);
const darkRoles = variables(css.split('@media (prefers-color-scheme:dark)')[1].split('@media')[0]);
const ink = variables(read('styles/generated/design-tokens.wxss').split('@media')[0]).ink;

function contrast(foreground, background) {
  const luma = hex => {
    let text = hex.slice(1);
    if (text.length === 3) text = [...text].map(c => c.repeat(2)).join('');
    const linear = [0, 2, 4].map(i => {
      const channel = parseInt(text.slice(i, i + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return linear.reduce((sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i], 0);
  };
  const [a, b] = [luma(foreground), luma(background)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

test('WeChat native navigation and page styles agree in both appearances', () => {
  assert.equal(app.darkmode, true);
  assert.equal(app.themeLocation, 'theme.json');
  assert.equal(app.window.navigationBarBackgroundColor, '@pageColor');
  assert.equal(app.window.navigationBarTextStyle, '@navText');
  assert.deepEqual(light, { navText: 'black', pageColor: lightRoles.page });
  assert.deepEqual(dark, { navText: 'white', pageColor: darkRoles.page });
  assert.equal(darkRoles.accent, '#eaff43');
});

test('daylight palette meets 4.5:1 for regular text and 3:1 for meaningful input edges', () => {
  assert.ok(ink, 'generated daylight ink role');
  const roles = { ...lightRoles, ink };
  const pairs = [
    ['ink', 'page'], ['ink', 'control'], ['ink', 'sheet'], ['ink', 'hero-wash'],
    ['muted', 'page'], ['muted', 'sheet'], ['hint', 'control'], ['disabled-ink', 'control'],
    ['accent', 'page'], ['accent', 'hero-wash'], ['on-accent', 'accent'], ['on-accent', 'pressed'],
    ['selected-ink', 'selected'], ['error-ink', 'page']
  ];
  for (const [fg, bg] of pairs) {
    assert.ok(contrast(roles[fg], roles[bg]) >= 4.5, `${fg} on ${bg}`);
  }
  assert.ok(contrast(roles.edge, roles.control) >= 3, 'input edge against control background');
});

test('original hero is decorative, bilingual, and precedes the first input', () => {
  const template = read('pages/index/index.wxml');
  const hero = template.match(/<view class="pace-hero">[\s\S]*?<view class="field">/)?.[0] || '';
  assert.match(hero, /pace-hero-contours\.svg" mode="aspectFit" aria-hidden="true"/);
  assert.match(hero, /aria-hidden="true">P<\/text>/);
  assert.match(hero, /\{\{m\.heroHeading\}\}/);
  assert.match(messagesFor('zh-CN').heroHeading, /[\p{Script=Han}]/u);
  assert.doesNotMatch(messagesFor('en').heroHeading, /[\p{Script=Han}]/u);
});
