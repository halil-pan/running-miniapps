import type { BrandEntry, GearItem } from '../models/index';

import { BRANDS } from './brand-catalog';

export { BRANDS };
export const BRAND_LOGO_DIR = '/assets/brands';

function normalize(input: string): string {
  return input
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[\s‘’'._·‐‑–—-]+/g, '');
}

function keys(brand: BrandEntry): string[] {
  return [brand.id, brand.name, ...brand.aliases].map(normalize);
}

export function findBrand(input: string): BrandEntry | undefined {
  const query = normalize(input);
  return query ? BRANDS.find((brand) => keys(brand).includes(query)) : undefined;
}

export function searchBrands(input: string): BrandEntry[] {
  const query = normalize(input);
  if (!query) return BRANDS;
  const exact: BrandEntry[] = [];
  const prefix: BrandEntry[] = [];
  const partial: BrandEntry[] = [];
  for (const brand of BRANDS) {
    const aliases = keys(brand);
    if (aliases.includes(query)) exact.push(brand);
    else if (aliases.some((key) => key.startsWith(query))) prefix.push(brand);
    else if (aliases.some((key) => key.includes(query))) partial.push(brand);
  }
  return [...exact, ...prefix, ...partial];
}

export function findBrandById(brandId: string | undefined): BrandEntry | undefined {
  const query = brandId ? normalize(brandId) : '';
  return query ? BRANDS.find((brand) => normalize(brand.id) === query) : undefined;
}

/** 名称优先；历史 ID 只在没有标签时兜底，不能给自定义名称套错图形。 */
export function resolveGearBrand(
  item: Pick<GearItem, 'brand' | 'brandId'>,
): BrandEntry | undefined {
  const label = (item.brand || '').trim();
  return label ? findBrand(label) : findBrandById(item.brandId);
}

/** 仅返回已审核并随包部署的本地资源路径；其余统一由调用方显示文字。 */
export function brandLogoPath(item: Pick<GearItem, 'brand' | 'brandId'>): string {
  const file = resolveGearBrand(item)?.logo;
  return file && /^[a-z0-9-]+\.png$/.test(file) ? `${BRAND_LOGO_DIR}/${file}` : '';
}

/** 无 Logo 时的首字母占位；中文品牌取第一个字 */
export function brandInitial(brand: string): string {
  const trimmed = brand.trim();
  if (!trimmed) {
    return '·';
  }
  return Array.from(trimmed)[0].toUpperCase();
}
