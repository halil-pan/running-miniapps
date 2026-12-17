import type { GearItem } from '../models/index';
import { brandLogoPath } from '../data/brands';

type Ctx = WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D;
type OffscreenCanvasNode = WechatMiniprogram.OffscreenCanvas;
interface BrandLogo {
  image: OffscreenCanvasNode;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 以 PNG 原始分辨率着色，排版时再缩小绘制。 */
const GEAR_LOGO_SIZE = 96;

const tintCache = new Map<string, BrandLogo>();
function loadInto(target: OffscreenCanvasNode, src: string): Promise<WechatMiniprogram.Image> {
  return new Promise((resolve, reject) => {
    const image = target.createImage();
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve(image);
    };
    const timeout = setTimeout(() => finish(new Error('logo load timed out')), 1500);
    image.onload = () => finish();
    image.onerror = () => finish(new Error('logo load failed'));
    try {
      image.src = src;
    } catch (error) {
      finish(error instanceof Error ? error : new Error('logo source rejected'));
    }
  });
}

/**
 * 把单色 PNG 染成当前模板的文字色，这样一份资产能同时服务日光/夜色。
 * 用离屏 canvas 的 `source-in` 合成；失败时由调用方回退到品牌文字。
 */
async function renderTinted(src: string, color: string): Promise<BrandLogo> {
  const key = `${src}|${color}`;
  const cached = tintCache.get(key);
  if (cached) {
    return cached;
  }

  const canvas = wx.createOffscreenCanvas({
    type: '2d',
    width: GEAR_LOGO_SIZE,
    height: GEAR_LOGO_SIZE,
  });
  const ctx: Ctx = canvas.getContext('2d');
  const image = await loadInto(canvas, src);

  ctx.clearRect(0, 0, GEAR_LOGO_SIZE, GEAR_LOGO_SIZE);
  ctx.drawImage(image, 0, 0, GEAR_LOGO_SIZE, GEAR_LOGO_SIZE);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, GEAR_LOGO_SIZE, GEAR_LOGO_SIZE);
  ctx.globalCompositeOperation = 'source-over';

  const pixels = ctx.getImageData(0, 0, GEAR_LOGO_SIZE, GEAR_LOGO_SIZE).data;
  let left = GEAR_LOGO_SIZE;
  let top = GEAR_LOGO_SIZE;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < GEAR_LOGO_SIZE; y++) {
    for (let x = 0; x < GEAR_LOGO_SIZE; x++) {
      if (pixels[(y * GEAR_LOGO_SIZE + x) * 4 + 3] < 16) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) throw new Error('empty brand logo');
  const logo = {
    image: canvas,
    x: left,
    y: top,
    width: right - left + 1,
    height: bottom - top + 1,
  };
  tintCache.set(key, logo);
  return logo;
}

/** 加载失败一律返回 null，海报保留品牌文字，不出现白图或空行 */
async function loadLogo(src: string, color: string): Promise<BrandLogo | null> {
  try {
    return await renderTinted(src, color);
  } catch (_error) {
    return null;
  }
}

/** 缩小海报品牌图形，将装备型号作为主要阅读信息。 */
export function fitPosterBrandLogo(
  logo: Pick<BrandLogo, 'width' | 'height'>,
  showGearName: boolean,
): { width: number; height: number } {
  const scale = Math.min((showGearName ? 52 : 76) / logo.width, 25 / logo.height);
  return { width: logo.width * scale, height: logo.height * scale };
}

export interface GearLogoMap {
  get(item: GearItem): BrandLogo | null;
}

/** 绘制前预加载：返回一个按装备取图的映射，缺图/失败都返回 null */
export async function preloadGearLogos(items: GearItem[], color: string): Promise<GearLogoMap> {
  const paths = new Set(items.map(brandLogoPath).filter(Boolean));
  const loaded = new Map(
    await Promise.all([...paths].map(async (src) => [src, await loadLogo(src, color)] as const)),
  );

  return {
    get(item: GearItem): BrandLogo | null {
      const src = brandLogoPath(item);
      return src ? (loaded.get(src) ?? null) : null;
    },
  };
}
