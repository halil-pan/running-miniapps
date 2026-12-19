const assert = require('node:assert/strict');
const test = require('node:test');
const companion = require('../miniprogram/companion');
const pageFile = require.resolve('../miniprogram/pages/index/index');
const appId = 'wx0000000000000002';

test('ROTD 入口只在有有效结果和目标配置时打开，不传数据也不保存', () => {
  let page, envVersion = 'trial';
  const calls = [], toasts = [];
  global.Page = (definition) => {
    page = { ...definition, data: { ...definition.data },
      setData(patch) { Object.assign(this.data, patch); } };
  };
  global.wx = {
    getAccountInfoSync: () => ({ miniProgram: { envVersion } }),
    navigateToMiniProgram: options => calls.push(options),
    showToast: ({ title }) => toasts.push(title),
    setStorageSync: () => assert.fail('不得写入本地计划')
  };
  try {
    require(pageFile);
    page.data.finishDuration = '00:50:00';
    page.onOpenRotd();
    assert.equal(calls.length, 0, 'unconfigured');
    delete require.cache[pageFile];
    companion.appId = appId;
    require(pageFile);
    page.onOpenRotd();
    assert.equal(calls.length, 0, 'no result');
    page.data.finishDuration = '00:50:00';
    page.data.staleResult = true;
    page.onOpenRotd();
    assert.equal(calls.length, 0, 'stale');
    page.data.staleResult = false;
    page.onOpenRotd();
    page.onOpenRotd();
    assert.equal(calls.length, 1, 'in flight');
    const { appId: target, path, envVersion: targetVersion } = calls[0];
    assert.deepEqual({ target, path, targetVersion }, { target: appId, path: 'pages/index/index', targetVersion: 'trial' });
    assert.ok(!Object.hasOwn(calls[0], 'extraData'));
    calls[0].fail({ errMsg: 'navigateToMiniProgram:fail cancel' });
    calls[0].complete();
    assert.equal(toasts.length, 0);
    envVersion = 'release';
    page.onOpenRotd();
    assert.equal(calls[1].envVersion, 'release');
    calls[1].fail({ errMsg: 'navigateToMiniProgram:fail system error' });
    calls[1].complete();
    assert.deepEqual(toasts, [page.data.m.openRotdError]);
    assert.equal(page.data.finishDuration, '00:50:00');
    assert.equal(page.data.openingRotd, false);
  } finally {
    companion.appId = '';
    delete require.cache[pageFile];
    delete global.wx;
    delete global.Page;
  }
});
