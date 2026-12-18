/** 品牌策略与小程序无持久状态的图形降级测试。 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { URL, fileURLToPath } from 'node:url';
import { clearTimeout, setTimeout } from 'node:timers';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const root = fileURLToPath(new URL('../miniprogram/', import.meta.url));
const assets = resolve(root, 'assets/brands');

function loadModule(entry, globals = {}, configureCatalog = () => {}) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} };
    cache.set(file, module);
    const source = readFileSync(file, 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const requireLocal = (name) => {
      assert.ok(name.startsWith('.'));
      return load(resolve(dirname(file), `${name}.ts`));
    };
    runInNewContext(
      outputText,
      {
        module,
        exports: module.exports,
        require: requireLocal,
        setTimeout,
        clearTimeout,
        ...globals,
      },
      { filename: file },
    );
    if (file.endsWith('/brand-catalog.ts')) configureCatalog(module.exports.BRANDS);
    return module.exports;
  }
  return load(resolve(root, entry));
}

test('88 个内置品牌均指向原始 PNG，且文件与历史来源清单一致', () => {
  const { BRANDS, brandLogoPath, findBrand } = loadModule('data/brands.ts');
  assert.equal(BRANDS.length, 88);
  assert.equal(new Set(BRANDS.map((brand) => brand.id)).size, 88);
  assert.equal(readdirSync(assets).filter((name) => name.endsWith('.png')).length, 88);
  assert.equal(new Set(BRANDS.map((brand) => brand.logo)).size, 88);
  for (const brand of BRANDS) {
    assert.equal(findBrand(brand.name)?.id, brand.id);
    assert.equal(
      brandLogoPath({ brandId: brand.id, brand: brand.name }),
      '/assets/brands/' + brand.logo,
    );
  }
  const csv = readFileSync(
    new URL('../docs/features/gear-brand-logo-sources.csv', import.meta.url),
    'utf8',
  );
  assert.equal(csv.trimEnd().split('\n').length, 89);
  assert.equal((csv.match(/[0-9a-f]{64}/g) || []).length, 88);
  for (const brand of BRANDS) {
    const bytes = readFileSync(resolve(assets, brand.logo));
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    assert.ok(csv.includes('/assets/brands/' + brand.logo + ',' + sha256 + ','), brand.name);
    assert.equal(bytes.readUInt32BE(16), 96);
    assert.equal(bytes.readUInt32BE(20), 96);
  }
  assert.ok(existsSync(resolve(assets, 'LICENSE.md')));
});

test('海报 Logo 尺寸降低，保留宽标和竖标原始比例及无型号模式', () => {
  const { fitPosterBrandLogo } = loadModule('services/brand-logo.ts');
  const wide = fitPosterBrandLogo({ width: 96, height: 32 }, true);
  assert.equal(wide.width, 52);
  assert.ok(Math.abs(wide.height - 52 / 3) < 0.0001);
  const tall = fitPosterBrandLogo({ width: 40, height: 80 }, true);
  assert.equal(tall.height, 25);
  assert.equal(tall.width, 12.5);
  assert.equal(fitPosterBrandLogo({ width: 96, height: 14 }, false).width, 76);
});

test('历史 ID、别名和全宽字符归一，冲突及未知品牌不串标', () => {
  const { findBrand, findBrandById, resolveGearBrand, brandLogoPath, brandInitial } =
    loadModule('data/brands.ts');
  assert.equal(findBrand(' Ｎｉｋｅ ')?.id, 'nike');
  assert.equal(findBrand('耐克')?.id, 'nike');
  assert.equal(findBrand('Ａｒｃ’ｔｅｒｙｘ')?.id, 'arcteryx');
  assert.equal(findBrand('Li ‑ Ning')?.id, 'lining');
  assert.equal(findBrandById(' NEW_BALANCE ')?.id, 'new-balance');
  assert.equal(resolveGearBrand({ brandId: 'NIKE', brand: '' })?.id, 'nike');
  assert.equal(resolveGearBrand({ brandId: 'nike', brand: '索康尼' })?.id, 'saucony');
  assert.equal(resolveGearBrand({ brandId: 'nike', brand: '自定义牌子' }), undefined);
  assert.equal(brandLogoPath({ brand: '自定义牌子' }), '');
  assert.equal(brandInitial(' 自定义牌子 '), '自');
});

test('文字占位持续到资源成功，过期的错误事件不会遮掉当前资源', () => {
  let definition;
  loadModule('components/brand-mark/brand-mark.ts', { Component: (value) => (definition = value) });
  const widget = {
    data: { src: '/assets/brands/a.png', ...definition.data },
    setData(update) {
      Object.assign(this.data, update);
    },
  };
  const event = (src) => ({ currentTarget: { dataset: { src } } });
  definition.methods.onImageLoad.call(widget, event(widget.data.src));
  assert.equal(widget.data.loadedSrc, widget.data.src);
  widget.data.src = '/assets/brands/b.png';
  definition.observers.src.call(widget);
  definition.methods.onImageError.call(widget, event('/assets/brands/a.png'));
  assert.equal(widget.data.failedSrc, '');
  definition.methods.onImageError.call(widget, event(widget.data.src));
  assert.equal(widget.data.loadedSrc, '');
  assert.equal(widget.data.failedSrc, widget.data.src);
});

test('导出本地图形地址受限，文件加载错误或无回调一律走文字', async () => {
  const configure = (catalog) => {
    catalog.find((brand) => brand.id === 'nike').logo = 'nike.png';
    catalog.find((brand) => brand.id === 'hoka').logo = '../bad.png';
  };
  const { brandLogoPath } = loadModule('data/brands.ts', {}, configure);
  assert.equal(brandLogoPath({ brand: '耐克' }), '/assets/brands/nike.png');
  assert.equal(brandLogoPath({ brand: 'HOKA' }), '');
  const item = { id: 'fixture', name: '鞋', brand: '耐克', category: 'shoes', accent: '#000000' };
  for (const fireError of [true, false]) {
    let reads = 0;
    const { preloadGearLogos } = loadModule(
      'services/brand-logo.ts',
      {
        setTimeout: (callback) => setTimeout(callback, 0),
        wx: {
          createOffscreenCanvas: () => ({
            getContext: () => ({}),
            createImage: () => ({
              set src(value) {
                reads += 1;
                assert.equal(value, '/assets/brands/nike.png');
                if (fireError) this.onerror();
              },
            }),
          }),
        },
      },
      configure,
    );
    const logos = await preloadGearLogos([item], '#ffffff');
    assert.equal(reads, 1);
    assert.equal(logos.get(item), null);
  }
});
