const test = require('node:test');
const assert = require('node:assert/strict');
const sitemap = require('../miniprogram/sitemap.json');

const rules = sitemap.rules;
const indexOf = page => rules.findIndex(rule => rule.page === page);

test('search indexing allows the calculator page only', () => {
  // First match wins, so the wildcard disallow must come after the allow rule.
  assert.deepEqual(rules[0], { action: 'allow', page: 'pages/index/index' });
  assert.deepEqual(rules.at(-1), { action: 'disallow', page: '*' });
  assert.ok(indexOf('pages/index/index') < indexOf('*'));
  assert.equal(indexOf('pages/forecast/forecast'), -1, 'forecast must fall through to the wildcard disallow');
});

test('every rule states an explicit action and page', () => {
  for (const rule of rules) {
    assert.ok(['allow', 'disallow'].includes(rule.action), rule.action);
    assert.equal(typeof rule.page, 'string');
    assert.ok(rule.page.length > 0);
  }
});
