import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { stageDevtoolsProject } from './devtools-isolation.mjs';

test('DevTools 验收每次隔离跑步记录、装备与配图，不改开发或生产源文件', () => {
  const unchanged = ['services/storage.ts', 'services/photo-store.ts', 'pages/poster/poster.ts'];
  const originals = unchanged.map((name) =>
    fs.readFileSync(path.join('miniprogram', name), 'utf8'),
  );
  const first = stageDevtoolsProject(process.cwd());
  const second = stageDevtoolsProject(process.cwd());
  try {
    assert.notEqual(first.prefix, second.prefix);
    assert.match(first.prefix, /^rotd:qa:[a-f0-9-]+:$/);
    const read = (project, name) =>
      fs.readFileSync(path.join(project.projectPath, 'miniprogram', name), 'utf8');
    assert.ok(read(first, unchanged[0]).includes("const PREFIX = '" + first.prefix + "';"));
    assert.ok(read(second, unchanged[0]).includes("const PREFIX = '" + second.prefix + "';"));
    for (const name of unchanged.slice(1)) {
      assert.match(read(first, name), /\/rotd-qa-photos-[a-f0-9-]+/);
      assert.doesNotMatch(read(first, name), /\/photos\x60;/);
    }
    assert.deepEqual(
      unchanged.map((name) => fs.readFileSync(path.join('miniprogram', name), 'utf8')),
      originals,
    );
  } finally {
    first.dispose();
    second.dispose();
  }
  assert.equal(fs.existsSync(first.projectPath), false);
  assert.equal(fs.existsSync(second.projectPath), false);
});
