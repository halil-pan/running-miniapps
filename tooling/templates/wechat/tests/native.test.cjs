const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
test('原生工程入口与公开配置保持独立', () => {
  assert.equal(require('../project.config.json').appid, 'touristappid');
  assert.deepEqual(require('../miniprogram/app.json').pages, ['pages/index/index']);
  assert.ok(fs.readFileSync('miniprogram/app.wxss', 'utf8').includes('./styles/generated/design-tokens.wxss'));
});
