import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { renderTokens, rootDir, runTokens, sourcePath } from './generator.mjs';

const rotd = 'running-of-the-day';
const pace = 'marathon-pace';
const themes = { [rotd]: ['dark'], [pace]: ['light', 'dark'] };
const inputs = {
  values: { ink: '#f8fafc' },
  overrides: { [pace]: { light: { ink: '#161e27' } } },
};

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'running-token-tests-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const sources = path.join(root, sourcePath);
  const mini = (app) => path.join(root, 'apps', app, 'miniprogram');
  const css = (app) => path.join(mini(app), 'styles', 'generated', 'design-tokens.wxss');
  fs.mkdirSync(path.dirname(sources), { recursive: true });
  for (const app of [rotd, pace]) {
    fs.mkdirSync(mini(app), { recursive: true });
    fs.copyFileSync(path.join(rootDir, 'apps', app, 'package.json'), path.join(mini(app), '../package.json'));
  }
  function seed(ink = '#f8fafc') {
    fs.writeFileSync(sources, JSON.stringify({ ...inputs, values: { ink } }));
  }
  seed();
  return { root, sources, mini, css, seed };
}

test('生成排序确定；共享浅色只作用于声明日间的应用，应用覆盖优先', () => {
  const shared = { light: { ink: '#14283a' } };
  const one = { values: { shadow: '#123456', ink: '#f8fafc' }, themeValues: shared, overrides: inputs.overrides };
  const two = { ...one, values: { ink: '#f8fafc', shadow: '#123456' } };
  assert.equal(renderTokens(one, rotd, themes), renderTokens(two, rotd, themes));
  assert.doesNotMatch(renderTokens(one, rotd, themes), /@media|#161e27|#14283a/);
  assert.match(renderTokens(one, pace, themes), /--ink: #161e27;[\s\S]+@media \(prefers-color-scheme: dark\)[\s\S]+--ink: #f8fafc;/);
  assert.match(renderTokens({ ...one, overrides: {} }, pace, themes), /--ink: #14283a;/);
  assert.throws(() => renderTokens(inputs, '../other', themes), /未知小程序/);
  assert.throws(() => renderTokens({ values: { ink: 'x; page {display:none}' } }, pace, themes), /非法设计变量/);
  assert.throws(() => renderTokens({ ...inputs, overrides: { [rotd]: { light: {} } } }, rotd, themes), /非法应用主题/);
  assert.throws(() => renderTokens({ ...inputs, themeValues: { dusk: {} } }, rotd, themes), /非法共享主题/);
  assert.throws(() => renderTokens({ ...inputs, themeValues: { light: { typo: '#ffffff' } } }, pace, themes), /非法覆盖值/);
});

test('只读检查捕获缺失、额外文件与双端漂移，写入仅限选中产品', (t) => {
  const { root, css, seed } = fixture(t);
  assert.throws(() => runTokens({ root, app: rotd, check: true }), /缺失/);
  assert.equal(fs.existsSync(path.dirname(css(rotd))), false);
  assert.equal(runTokens({ root, app: rotd }), true);
  assert.equal(fs.existsSync(css(pace)), false);
  assert.equal(runTokens({ root, app: pace }), true);
  assert.equal(runTokens({ root, app: rotd, check: true }), false);
  assert.equal(runTokens({ root, app: rotd }), false);
  const baseline = fs.readFileSync(css(rotd));
  const extra = path.join(path.dirname(css(rotd)), 'old.wxss');
  fs.writeFileSync(extra, 'old');
  assert.throws(() => runTokens({ root, app: rotd, check: true }), /多余：old.wxss/);
  assert.throws(() => runTokens({ root, app: rotd }), /多余文件/);
  assert.equal(fs.readFileSync(extra, 'utf8'), 'old');
  assert.deepEqual(fs.readFileSync(css(rotd)), baseline);
  fs.unlinkSync(extra);
  const before = [rotd, pace].map((app) => fs.readFileSync(css(app)));
  seed('#abcdef');
  for (const app of [rotd, pace]) {
    assert.throws(() => runTokens({ root, app, check: true }), /不同：design-tokens.wxss/);
  }
  assert.deepEqual([rotd, pace].map((app) => fs.readFileSync(css(app))), before);
  assert.equal(runTokens({ root, app: rotd }), true);
  assert.equal(runTokens({ root, app: rotd, check: true }), false);
  assert.deepEqual(fs.readFileSync(css(pace)), before[1]);
  assert.equal(runTokens({ root, app: pace }), true);
  assert.equal(runTokens({ root, app: pace, check: true }), false);
  fs.unlinkSync(css(pace));
  assert.throws(() => runTokens({ root, app: pace, check: true }), /缺失/);
  assert.equal(fs.existsSync(css(pace)), false);
  assert.equal(runTokens({ root, app: pace }), true);
});

test('拒绝跟随生成目录或输出文件的软链接', (t) => {
  const { root, mini, css } = fixture(t);
  const external = path.join(root, 'external');
  fs.mkdirSync(external);
  const styles = path.join(mini(rotd), 'styles');
  fs.symlinkSync(external, styles);
  assert.throws(() => runTokens({ root, app: rotd }), /拒绝操作/);
  assert.deepEqual(fs.readdirSync(external), []);
  fs.unlinkSync(styles);
  const target = path.join(external, 'unchanged.wxss');
  fs.writeFileSync(target, 'unchanged');
  fs.mkdirSync(path.dirname(css(rotd)), { recursive: true });
  fs.symlinkSync(target, css(rotd));
  assert.throws(() => runTokens({ root, app: rotd }), /不是普通文件/);
  assert.equal(fs.readFileSync(target, 'utf8'), 'unchanged');
});

test('监听先生成自己的 WXSS 并跟踪共享值修改，不写另一个应用', { timeout: 10000 }, async (t) => {
  const { root, css, seed } = fixture(t);
  const tool = path.join(root, 'tooling', 'design-token-generator');
  fs.mkdirSync(tool, { recursive: true });
  fs.mkdirSync(path.join(root, 'scripts'));
  fs.copyFileSync(path.join(rootDir, 'scripts/apps.mjs'), path.join(root, 'scripts/apps.mjs'));
  for (const name of ['generate.mjs', 'generator.mjs']) {
    fs.copyFileSync(path.join(rootDir, 'tooling', 'design-token-generator', name), path.join(tool, name));
  }
  const process = spawn(globalThis.process.execPath, [path.join(tool, 'generate.mjs'), '--app', rotd, '--watch']);
  const finished = once(process, 'exit');
  t.after(async () => { process.kill(); await finished; });
  const [first] = await once(process.stdout, 'data');
  assert.match(first.toString(), /generated/);
  assert.match(fs.readFileSync(css(rotd), 'utf8'), /#f8fafc/);
  const next = once(process.stdout, 'data');
  seed('#abcdef');
  const [second] = await next;
  assert.match(second.toString(), /generated/);
  assert.match(fs.readFileSync(css(rotd), 'utf8'), /#abcdef/);
  assert.equal(fs.existsSync(css(pace)), false);
});
