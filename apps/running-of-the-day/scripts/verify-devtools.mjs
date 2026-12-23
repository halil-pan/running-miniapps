import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stageDevtoolsProject } from './devtools-isolation.mjs';
import { execFileSync } from 'node:child_process';
import automator from 'miniprogram-automator';
import { buildActivityFit } from './fit-fixture.mjs';

const stage = stageDevtoolsProject(process.cwd(), process.env.ROTD_DEVTOOLS_CONFIG);
const qaLanguageKey = `${stage.prefix}qa-language`;
const cliPath =
  process.env.WECHAT_DEVTOOLS_CLI || '/Applications/wechatwebdevtools.app/Contents/MacOS/cli';
const out = path.resolve(process.env.ROTD_SCREENSHOTS || '.tmp/issue-15-devtools');
const gearKey = `${stage.prefix}gear:v2`;
const today = new Date();
const todayDate = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
  .map((part) => String(part).padStart(2, '0'))
  .join('-');
const importedDate = '2026-12-09';
const dayKey = (date) => `${stage.prefix}day:${date}`;
const pageUrl = (name, date) => `/pages/${name}/${name}${date ? `?date=${date}` : ''}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(ref, label) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const value = await ref();
    if (value) return value;
    await sleep(100);
  }
  throw new Error(`等待超时：${label}`);
}

// The runner is on the right of the bundled 1080 × 1025 photo. Keep them
// visible even in the 9:16 crop. Never write fixtures into the source tree.
function runnerPhoto() {
  const source = path.resolve('miniprogram/assets/poster/night-run.jpg');
  const file = path.join(out, 'runner-fixture.png');
  execFileSync('sips', [
    '--cropToHeightWidth',
    '1025',
    '820',
    '--cropOffset',
    '0',
    '260',
    '--resampleHeightWidthMax',
    '820',
    '-s',
    'format',
    'png',
    source,
    '--out',
    file,
  ]);
  return fs.readFileSync(file, 'base64');
}

async function main() {
  // WeChat DevTools does not mock the synchronous getAppBaseInfo result reliably.
  // Inject only its input in this disposable copy; normalization and page lifecycle remain real.
  const localeSource = path.join(stage.projectPath, 'miniprogram/i18n/index.ts');
  const hostLanguage = 'wx.getAppBaseInfo?.()?.language';
  const localeCode = fs.readFileSync(localeSource, 'utf8');
  assert.ok(localeCode.includes(hostLanguage), '缺少 QA 语言注入点');
  fs.writeFileSync(
    localeSource,
    localeCode.replace(
      hostLanguage,
      `(wx.getStorageSync(${JSON.stringify(qaLanguageKey)}) || (${hostLanguage}))`,
    ),
  );

  fs.mkdirSync(out, { recursive: true });
  const tool = await automator.launch({
    cliPath,
    projectPath: stage.projectPath,
    trustProject: true,
  });
  const shot = (name) => tool.screenshot({ path: path.join(out, `${name}.png`) });
  const current = (name) =>
    waitFor(async () => {
      const page = await tool.currentPage();
      return page?.path === `pages/${name}/${name}` && page;
    }, name);
  const storage = {
    get: (key) => tool.callWxMethod('getStorageSync', key),
    set: (key, value) => tool.callWxMethod('setStorageSync', key, value),
    remove: (key) => tool.callWxMethod('removeStorageSync', key),
  };

  const fixtures = [
    ['shoes', 'Nike', 'Alphafly 3'],
    ['top', 'Tracksmith', 'Van Cortlandt Singlet'],
    ['watch', 'COROS', 'PACE 4'],
    ['hat', 'Ciele', 'GOCap'],
    ['socks', 'Feetures', 'Elite Ultra Light Cushion Mini Crew — 竞速长型号'],
  ].map(([category, brand, name], index) => ({
    id: `issue15-${index}`,
    category,
    brand,
    name,
    accent: '#eaff43',
    archived: index === 4,
  }));
  const original = new Map();
  for (const key of [dayKey(todayDate), dayKey(importedDate), gearKey]) {
    original.set(key, await storage.get(key));
  }

  try {
    const system = await tool.systemInfo();
    console.log(`DevTools ${system.SDKVersion} · ${system.model}`);
    await storage.remove(dayKey(todayDate));
    await storage.remove(dayKey(importedDate));
    await storage.set(gearKey, { schemaVersion: 2, items: [] });
    await tool.mockWxMethod('requirePrivacyAuthorize', { errMsg: 'requirePrivacyAuthorize:ok' });
    await tool.mockWxMethod('saveImageToPhotosAlbum', { errMsg: 'saveImageToPhotosAlbum:ok' });

    await tool.reLaunch(pageUrl('index'));
    let page = await current('index');
    assert.equal(await page.data('hasRun'), false);
    await shot('01-home-empty');
    await page.callMethod('openFitGuide');
    await shot('fit-help');
    await page.callMethod('closeFitGuide');
    assert.equal(await page.data('showFitGuide'), false);
    await (await page.$('.home-actions .btn--ghost')).tap();
    page = await current('run-edit');
    await shot('manual-entry');
    const fit = buildActivityFit({ pointCount: 150, distanceMeters: 10240, durationSec: 3096 });
    const fitPath = await page.callMethod(
      'stageFitFixture',
      Buffer.from(fit.bytes).toString('base64'),
    );
    await tool.mockWxMethod('chooseMessageFile', {
      tempFiles: [{ name: 'activity.fit', path: fitPath, size: fit.bytes.length }],
    });
    await tool.reLaunch(pageUrl('index'));
    page = await current('index');
    await (await page.$('.home-actions .btn--primary')).tap();
    page = await current('run-edit');
    await waitFor(async () => (await page.data('fitCells')).length, 'FIT 摘要');
    await shot('02-fit-confirmation');
    await page.callMethod('applyFit');
    assert.equal(await page.data('dateKey'), importedDate);
    await page.callMethod('toggleMore');
    await page.callMethod('onFeelingTap', { currentTarget: { dataset: { value: 3 } } });
    await page.callMethod('onTemperatureInput', { detail: { value: '-2.5' } });
    await shot('fit-filled');
    assert.equal(await page.data('creating'), true);
    await (await page.$('.edit__save')).tap();
    page = await current('gear');
    await page.callMethod('toggleAddForm');
    await shot('gear-form');
    const picker = await page.$('brand-picker');
    await picker.callMethod('toggle');
    await shot('gear-brands');
    await picker.callMethod('onQuery', { detail: { value: 'ASICS' } });
    assert.ok((await picker.data('options')).length > 0);
    await picker.callMethod('toggle');
    await page.callMethod('onNameInput', { detail: { value: 'Daily Trainer' } });
    await page.callMethod('onBrandChange', { detail: { value: 'Demo' } });
    await page.callMethod('submitAdd');
    assert.equal(await page.data('selectedCount'), 1);
    assert.equal((await storage.get(dayKey(importedDate))).run.track.points.length > 1, true);
    await shot('03-gear-added');
    await page.callMethod('skipGear');
    page = await current('poster');
    const ready = (p) =>
      waitFor(async () => {
        if (await p.data('previewBusy')) return null;
        if ((await p.data('renderedVersion')) !== (await p.data('previewVersion'))) return null;
        return p.data('previewPath');
      }, '分享卡 PNG');
    const save = async (p, name, height = 1440) => {
      const preview = await ready(p);
      assert.equal(await (await p.$('.poster-image')).attribute('src'), preview);
      await p.callMethod('savePoster');
      await waitFor(async () => !(await p.data('exporting')), '保存图片');
      assert.equal(await p.data('lastExportPath'), preview);
      assert.equal(await p.data('saveFailure'), '');
      const png = Buffer.from(await p.callMethod('getExportPreview'), 'base64');
      assert.equal(png.readUInt32BE(0), 0x89504e47);
      assert.equal(png.readUInt32BE(16), 1080);
      assert.equal(png.readUInt32BE(20), height);
      fs.writeFileSync(path.join(out, `${name}.png`), png);
      return png;
    };
    const noPhotoPng = await save(page, '04-no-photo-track-default');
    await tool.mockWxMethod('showShareImageMenu', {
      errMsg: 'showShareImageMenu:fail unavailable',
    });
    await page.callMethod('sharePoster');
    await waitFor(
      async () => (await page.data('exportError')).includes('请先保存图片'),
      '分享图片降级',
    );
    await page.callMethod('refresh');
    await ready(page);
    await shot('05-poster-preview');
    for (const panel of ['layout', 'photo', 'data', 'gear']) {
      await page.callMethod('choosePanel', { currentTarget: { dataset: { panel } } });
      assert.equal(await page.data('activePanel'), panel);
      await shot(`panel-${panel}`);
    }
    const canvasBeforeEdit = (await page.data('canvasInstances'))[0].id;
    await (await page.$('.poster-edit')).tap();
    page = await current('run-edit');
    assert.equal(await page.data('temperatureInput'), '-2.5');
    assert.equal(await page.data('distanceInput'), '10.24');
    await shot('edit-return');
    assert.equal(await page.data('creating'), false);
    await (await page.$('.edit__save')).tap();
    page = await current('poster');
    await ready(page);

    assert.equal((await page.data('canvasInstances'))[0].id, canvasBeforeEdit);
    const imported = await storage.get(dayKey(importedDate));
    await storage.set(gearKey, { schemaVersion: 2, items: fixtures });
    const gearIds = fixtures.map(({ id }) => id);
    await storage.set(dayKey(importedDate), { ...imported, gearIds, posterGearIds: undefined });
    await page.callMethod('openGear');
    page = await current('gear');
    assert.equal(await page.data('selectedCount'), 3);
    await page.callMethod('removeGear', { currentTarget: { dataset: { id: gearIds[0] } } });
    await page.callMethod('toggleGear', { currentTarget: { dataset: { id: gearIds[4] } } });
    await page.callMethod('moveGear', { currentTarget: { dataset: { index: 2, dir: 'up' } } });
    await page.callMethod('goNext');
    page = await current('poster');
    assert.deepEqual((await storage.get(dayKey(importedDate))).gearIds, gearIds);
    assert.deepEqual(
      (await page.data('model')).gear.map(({ id }) => id),
      [gearIds[1], gearIds[4], gearIds[2]],
    );

    const photoPath = await page.callMethod('stagePhotoFixture', runnerPhoto());
    await tool.mockWxMethod('chooseMedia', { tempFiles: [{ tempFilePath: photoPath }] });
    await tool.mockWxMethod('cropImage', { tempFilePath: photoPath });
    await page.callMethod('chooseFromAlbum');
    await waitFor(async () => (await page.data('model')).photo, '照片落盘');
    const withPhoto = await storage.get(dayKey(importedDate));
    await page.callMethod('choosePanel', { currentTarget: { dataset: { panel: 'photo' } } });
    await page.callMethod('chooseRatio', { currentTarget: { dataset: { ratio: '1:1' } } });
    const original = await save(page, 'filter-original', 1080);
    const chooseFilter = (filter) =>
      page.callMethod('chooseFilter', { currentTarget: { dataset: { filter } } });
    for (const filter of ['dusk', 'pan', 'light', 'film', 'trail']) {
      await chooseFilter(filter);
      const filtered = await save(page, 'filter-' + filter, 1080);
      assert.equal((await page.data('model')).layout.photoFilter, filter);
      assert.equal(await page.data('photoNotice'), '');
      assert.ok(!filtered.equals(original), filter);
      if (filter === 'film') {
        assert.ok(!(await page.$('.filter-strength')));
        await tool.callWxMethod('hideToast');
        await shot('film-controls');
        const pathBeforeZoom = await ready(page);
        await (await page.$('.poster-image')).tap();
        await waitFor(() => page.data('zoomed'), '放大当前预览');
        assert.equal(await (await page.$('.poster-detail-image')).attribute('src'), pathBeforeZoom);
        await (await page.$('.poster-details')).scrollTo(0, 1440);
        await shot('film-details');
        await (await page.$('.poster-close')).tap();
        await waitFor(async () => !(await page.data('zoomed')), '关闭放大预览');
        assert.equal(await page.data('activePanel'), 'photo');
        assert.equal(await ready(page), pathBeforeZoom);
      }
    }
    await tool.callWxMethod('hideToast');
    await shot('filter-controls');
    await page.callMethod('changeStrength', { detail: { value: 0 } });
    // Canvas rasterization can differ between redraws. Pixel identity is tested on raw RGBA.
    await save(page, 'filter-zero', 1080);
    assert.equal((await page.data('model')).layout.strengths.trail, 0);
    await page.callMethod('changeStrength', { detail: { value: 75 } });
    assert.ok(!(await save(page, 'filter-75', 1080)).equals(original));
    for (const [ratio, height] of [
      ['1:1', 1080],
      ['4:5', 1350],
      ['9:16', 1920],
      ['3:4', 1440],
    ]) {
      await page.callMethod('chooseRatio', { currentTarget: { dataset: { ratio } } });
      await save(page, 'frame-' + height, height);
    }
    await chooseFilter('original');
    await ready(page);
    await storage.set(dayKey(importedDate), {
      ...withPhoto,
      posterGearIds: [],
      photo: { ...withPhoto.photo, path: `${withPhoto.photo.path}.missing` },
    });
    await page.callMethod('refresh');
    await waitFor(
      async () => (await page.data('photoNotice')).includes('默认夜跑背景'),
      '丢失照片回退',
    );
    assert.deepEqual(await save(page, 'missing-photo-fallback'), noPhotoPng);
    const noPhoto = { ...withPhoto };
    delete noPhoto.photo;
    const noTrack = { ...withPhoto.run };
    delete noTrack.track;
    const metricKeys = ['time', 'pace', 'feeling', 'temperature'];
    const imageVariants = [
      [withPhoto, 4, 3],
      [withPhoto, 3, 2],
      [withPhoto, 2, 1],
      [{ ...withPhoto, run: noTrack }, 1, 0],
      [{ ...noPhoto, run: noTrack }, 0, 0],
    ];
    for (const [entry, metricCount, gearCount] of imageVariants) {
      await storage.set(dayKey(importedDate), {
        ...entry,
        posterMetrics: metricKeys.slice(0, metricCount),
        posterGearIds: withPhoto.posterGearIds.slice(0, gearCount),
      });
      await tool.reLaunch(pageUrl('poster', importedDate));
      page = await current('poster');
      await ready(page);
      const model = await page.data('model');
      assert.equal(model.metrics.length, metricCount);
      assert.equal(model.gear.length, gearCount);
      await save(page, `variant-${metricCount}-metrics-${gearCount}-gear`);
      if (metricCount === 4) await shot('06-photo-preview');
    }

    await tool.mockWxMethod('requirePrivacyAuthorize', {
      errMsg: 'requirePrivacyAuthorize:fail privacy auth deny',
    });
    await tool.mockWxMethod('showModal', { confirm: false, cancel: true });
    await page.callMethod('savePoster');
    await waitFor(async () => (await page.data('saveFailure')) === 'PRIVACY_DENIED', '隐私拒绝');
    await tool.mockWxMethod('requirePrivacyAuthorize', { errMsg: 'requirePrivacyAuthorize:ok' });
    await tool.mockWxMethod('saveImageToPhotosAlbum', {
      errMsg: 'saveImageToPhotosAlbum:fail auth deny',
    });
    await page.callMethod('savePoster');
    await waitFor(async () => (await page.data('saveFailure')) === 'ALBUM_DENIED', '相册拒绝');
    // Returning without committing a draft must keep the valid preview and skip querying
    // the resumed page's native canvas. A committed change must still regenerate.
    await storage.set(dayKey(importedDate), withPhoto);
    await page.callMethod('refresh');
    await ready(page);
    assert.ok((await page.data('model')).photo);
    assert.ok((await page.data('model')).gear.length > 0);
    await page.callMethod('choosePanel', { currentTarget: { dataset: { panel: 'gear' } } });
    const instanceBeforeBack = (await page.data('canvasInstances'))[0].id;
    const imageBeforeBack = await page.data('previewPath');
    const versionBeforeBack = await page.data('previewVersion');
    await page.callMethod('openGear');
    await current('gear');
    await tool.navigateBack();
    page = await current('poster');
    await ready(page);
    assert.equal((await page.data('canvasInstances'))[0].id, instanceBeforeBack);
    assert.equal(await page.data('previewPath'), imageBeforeBack);
    assert.equal(await page.data('previewVersion'), versionBeforeBack);
    assert.ok((await page.data('model')).photo);
    assert.equal(await page.data('previewError'), '');

    await page.callMethod('openGear');
    page = await current('gear');
    for (const id of withPhoto.posterGearIds.slice(1)) {
      await page.callMethod('removeGear', { currentTarget: { dataset: { id } } });
    }
    await page.callMethod('goNext');
    page = await current('poster');
    await waitFor(async () => (await page.data('model'))?.gear.length === 1, '新装备已载入');
    await ready(page);
    assert.notEqual((await page.data('canvasInstances'))[0].id, instanceBeforeBack);
    assert.notEqual(await page.data('previewPath'), imageBeforeBack);

    // The exact missing-callback fault is injected in the unit test. Exercise its real
    // route replacement here, including another onLoad, a fresh canvas and panel state.
    await page.callMethod('reopenPreview');
    page = await waitFor(async () => {
      const top = await tool.currentPage();
      return top?.path === 'pages/poster/poster' && top.query.panel === 'gear' ? top : null;
    }, '预览页已重开');
    await ready(page);
    assert.equal(await page.data('activePanel'), 'gear');
    assert.equal((await page.data('model')).gear.length, 1);

    const previousPreview = await page.data('previewPath');
    await tool.mockWxMethod('canvasToTempFilePath', {
      errMsg: 'canvasToTempFilePath:fail regression',
    });
    await page.callMethod('refresh');
    await waitFor(
      async () => (await page.data('previewError')) && !(await page.data('previewBusy')),
      '预览更新失败反馈',
    );
    assert.equal(await page.data('previewPath'), previousPreview);
    assert.notEqual(await page.data('renderedVersion'), await page.data('previewVersion'));
    assert.equal(await page.data('lastExportPath'), '');
    await shot('07-preview-retry');

    await tool.restoreWxMethod('canvasToTempFilePath');
    const canvasBeforeRetry = (await page.data('canvasInstances'))[0].id;
    await (await page.$('.poster-retry__action')).tap();
    await ready(page);
    assert.notEqual((await page.data('canvasInstances'))[0].id, canvasBeforeRetry);
    assert.equal(await page.data('previewError'), '');
    await storage.set(dayKey(importedDate), withPhoto);
    await tool.reLaunch(pageUrl('poster', importedDate));
    page = await current('poster');
    await ready(page);
    await page.callMethod('removePhoto');
    assert.equal((await storage.get(dayKey(importedDate))).photo, undefined);

    await tool.reLaunch(pageUrl('run-edit', todayDate));
    page = await current('run-edit');
    await page.callMethod('onDistanceInput', { detail: { value: '5' } });
    await page.callMethod('onMinutesInput', { detail: { value: '27' } });
    await shot('manual-filled');
    assert.equal(await page.data('creating'), true);
    await (await page.$('.edit__save')).tap();
    page = await current('gear');
    await page.callMethod('skipGear');
    page = await current('poster');
    await ready(page);
    assert.equal((await page.data('model')).track, undefined);
    await tool.mockWxMethod('saveImageToPhotosAlbum', { errMsg: 'saveImageToPhotosAlbum:ok' });
    await save(page, 'manual-no-track');
    await page.callMethod('toggleAttribution');
    await save(page, 'manual-no-attribution');
    const referenceGear = [
      { ...fixtures[0], brand: 'ASICS', name: 'Novablast 5' },
      { ...fixtures[1], brand: 'Tracksmith', name: 'Van Cortlandt Singlet' },
      { ...fixtures[2], brand: 'Garmin', name: 'Forerunner 965' },
    ];
    await storage.set(gearKey, { schemaVersion: 2, items: referenceGear });
    await storage.set(dayKey(importedDate), {
      gearIds: referenceGear.map(({ id }) => id),
      run: {
        ...imported.run,
        distanceKm: 2.47,
        durationSec: 1243,
        track: {
          aspect: 0.72,
          sourceCount: 13,
          points: [
            [0.44, 0.01],
            [0.13, 0.024],
            [0.042, 0.06],
            [0, 0.128],
            [0.146, 0.91],
            [0.201, 0.981],
            [0.28, 1],
            [0.9, 0.87],
            [0.973, 0.83],
            [1, 0.7],
            [0.992, 0.11],
            [0.95, 0.022],
            [0.88, 0],
            [0.55, 0.005],
          ].map(([x, y]) => ({ x, y })),
        },
      },
    });
    await tool.reLaunch(pageUrl('poster', importedDate));
    page = await current('poster');
    await save(page, 'reference-layout');
    await shot('reference-preview');
    const sixGear = [
      { ...referenceGear[0], brand: 'Nike', name: 'Vaporfly 3' },
      ...referenceGear.slice(1),
      {
        id: 'issue16-shorts',
        brand: 'lululemon',
        name: 'Fast and Free',
        category: 'bottom',
        accent: '#eaff43',
      },
      { id: 'issue16-cap', brand: 'Ciele', name: 'GOCap', category: 'hat', accent: '#eaff43' },
      {
        id: 'issue16-socks',
        brand: 'Feetures',
        name: 'Elite Ultra Light',
        category: 'socks',
        accent: '#eaff43',
      },
    ];
    await storage.set(gearKey, { schemaVersion: 2, items: sixGear });
    const referenceDay = await storage.get(dayKey(importedDate));
    await storage.set(dayKey(importedDate), {
      ...referenceDay,
      posterGearIds: sixGear.map(({ id }) => id),
      posterLayout: undefined,
    });
    await tool.reLaunch(pageUrl('poster', importedDate));
    page = await current('poster');
    await ready(page);
    assert.equal((await page.data('model')).gear.length, 6);
    await save(page, 'layout-a-left-kit-logo-name');
    await sleep(1800);
    await tool.callWxMethod('pageScrollTo', { selector: '#poster-layout-panel', duration: 0 });
    await shot('layout-controls');
    const corner = (block, value) =>
      page.callMethod('chooseCorner', { currentTarget: { dataset: { block, corner: value } } });
    const brandMode = (mode) =>
      page.callMethod('chooseBrandMode', { currentTarget: { dataset: { mode } } });
    const toggle = (field) =>
      page.callMethod('toggleGearDetail', { currentTarget: { dataset: { field } } });
    await corner('gearCorner', 'bottom-right');
    await toggle('showGearName');
    await save(page, 'layout-b-right-kit-icons-logo');
    await corner('runCorner', 'bottom-right');
    assert.equal((await page.data('model')).layout.gearCorner, 'top-left');
    await corner('gearCorner', 'top-right');
    await toggle('showGearName');
    await brandMode('hidden');
    await save(page, 'layout-c-upper-kit-icons-model');
    await corner('runCorner', 'top-right');
    assert.equal((await page.data('model')).layout.gearCorner, 'bottom-right');
    await corner('gearCorner', 'bottom-left');
    await brandMode('name');
    await toggle('showGearIcon');
    await tool.reLaunch(pageUrl('poster', importedDate));
    page = await current('poster');
    await ready(page);
    assert.equal((await page.data('model')).layout.brandMode, 'name');
    assert.equal((await page.data('model')).layout.showGearIcon, false);
    const posterZh = await save(page, 'layout-d-brand-text-model');
    await tool.reLaunch(pageUrl('gear-manage'));
    page = await current('gear-manage');
    await shot('gear-library');
    await tool.reLaunch(pageUrl('index'));
    page = await current('index');
    assert.equal(await page.data('hasRun'), true);
    await shot('home-record');
    await page.callMethod('loadDay', importedDate);
    await shot('home-track');
    console.log(
      `ROTD 微信模拟器：宿主外观 ${system.theme ?? '未报告'}，语言 ${system.language ?? '未报告'}`,
    );
    await storage.set(qaLanguageKey, 'en_US');
    try {
      await tool.reLaunch(pageUrl('index'));
      page = await current('index');
      await waitFor(async () => (await page.data('locale')) === 'en', '跟随微信英语');
      await shot('locale-en-home');
      for (const [target, output] of [
        ['run-edit', 'record'],
        ['gear', 'gear'],
        ['gear-manage', 'gear-library'],
        ['poster', 'poster'],
      ]) {
        await tool.reLaunch(pageUrl(target, importedDate));
        page = await current(target);
        await waitFor(async () => (await page.data('locale')) === 'en', '英语页面：' + target);
        if (target === 'poster') {
          await ready(page);
          const posterEn = await save(page, 'locale-en-poster-export');
          assert.deepEqual(posterEn, posterZh, '界面英语不改变同一记录的分享图 PNG');
        }
        await shot('locale-en-' + output);
        if (target === 'poster') {
          await page.callMethod('choosePanel', { currentTarget: { dataset: { panel: 'photo' } } });
          await page.callMethod('chooseFilter', {
            currentTarget: { dataset: { filter: 'trail' } },
          });
          await ready(page);
          await shot('filter-controls-en');
        }
      }
    } finally {
      await storage.remove(qaLanguageKey);
    }
    console.log(`DevTools 验收通过 → ${out}`);
  } finally {
    try {
      for (const [key, value] of original) {
        if (value === '') await storage.remove(key);
        else await storage.set(key, value);
      }
    } finally {
      await tool.close();
    }
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(stage.dispose);
