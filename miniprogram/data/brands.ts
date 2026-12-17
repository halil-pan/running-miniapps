import type { BrandEntry, GearItem } from '../models/index';

import { BRANDS } from './brand-catalog';

export { BRANDS };
export const BRAND_LOGO_DIR = '/assets/brands';

function normalize(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\s’'._-]+/g, '');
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
  if (!brandId) {
    return undefined;
  }
  return BRANDS.find((brand) => brand.id === brandId);
}

/** 品牌 Logo 的小程序内绝对路径；未收录品牌返回空字符串 */
export function brandLogoPath(item: Pick<GearItem, 'brand' | 'brandId'>): string {
  const brand = findBrandById(item.brandId) ?? findBrand(item.brand);
  if (!brand || !brand.logo) {
    return '';
  }
  return `${BRAND_LOGO_DIR}/${brand.logo}`;
}

/** 无 Logo 时的首字母占位；中文品牌取第一个字 */
export function brandInitial(brand: string): string {
  const trimmed = brand.trim();
  if (!trimmed) {
    return '·';
  }
  return Array.from(trimmed)[0].toUpperCase();
}
