import { initialLocale, localeUi, t, translateNotice, type LocaleUi } from '../../i18n/index';
import { PHOTO_FILTERS } from '../../models/index';
import type { PosterLayout, PosterMetric } from '../../models/index';
import {
  getDayEntry,
  getGearLibrary,
  savePosterLayout,
  savePosterMetrics,
} from '../../services/storage';
import { buildPosterData, type CanvasPosterModel } from '../../services/poster';
import { drawPoster } from '../../services/poster-canvas';
import { PHOTO_CROP_SCALE, commitDayPhoto, removeDayPhoto } from '../../services/photo-store';
import { ensurePrivacyAuthorize } from '../../services/privacy';
import {
  isPosterBrandMode,
  isPosterCorner,
  movePosterBlock,
  POSTER_BRAND_MODES,
  POSTER_RATIOS,
  filterStrength,
  POSTER_CORNERS,
} from '../../services/poster-layout';
import { todayKey } from '../../utils/date';
import { classifyChooseFailure } from '../../utils/choose-failure';
import { classifySaveFailure, isAlbumSaveFailure } from '../../utils/save-failure';
import type { AlbumSaveFailure, SaveFailure } from '../../utils/save-failure';

const POSTER_PANELS = [
  { key: 'layout', label: '布局', icon: 'layout' },
  { key: 'photo', label: '照片', icon: 'image' },
  { key: 'data', label: '数据', icon: 'bar-chart' },
  { key: 'gear', label: '装备', icon: 'shirt' },
] as const;
type PosterPanel = (typeof POSTER_PANELS)[number]['key'];
const CORNER_ICONS = {
  'top-left': 'corner-tl',
  'top-right': 'corner-tr',
  'bottom-left': 'corner-bl',
  'bottom-right': 'corner-br',
} as const;

class PosterCanvasQueryTimeout extends Error {
  constructor() {
    super(t('canvasNoResponse'));
  }
}

interface PosterDataView extends LocaleUi {
  ratios: typeof POSTER_RATIOS;
  strength: number;
  filters: typeof PHOTO_FILTERS;
  panels: typeof POSTER_PANELS;
  activePanel: PosterPanel;
  isCreating: boolean;
  dateKey: string;
  corners: typeof POSTER_CORNERS;
  cornerIcons: typeof CORNER_ICONS;
  brandModes: typeof POSTER_BRAND_MODES;
  model: CanvasPosterModel | null;
  photoBusy: boolean;
  photoNotice: string;
  exporting: boolean;
  exportError: string;
  lastExportPath: string;
  saveFailure: SaveFailure | '';
  canvasInstances: { id: string }[];
  zoomed: boolean;
  previewPath: string;
  previewBusy: boolean;
  previewError: string;
  previewVersion: number;
  renderedVersion: number;
  sharing: boolean;
}

Page({
  data: {
    ...initialLocale,
    dateKey: '',
    panels: POSTER_PANELS,
    activePanel: 'layout',
    isCreating: false,
    corners: POSTER_CORNERS,
    cornerIcons: CORNER_ICONS,
    ratios: POSTER_RATIOS,
    strength: 50,
    filters: PHOTO_FILTERS,
    brandModes: POSTER_BRAND_MODES,
    model: null,
    photoBusy: false,
    photoNotice: '',
    exporting: false,
    exportError: '',
    lastExportPath: '',
    saveFailure: '',
    canvasInstances: [{ id: 'poster-canvas-0' }],
    zoomed: false,
    previewPath: '',
    previewBusy: false,
    previewError: '',
    previewVersion: 0,
    renderedVersion: -1,
    sharing: false,
  } as PosterDataView,

  onLoad(options: Record<string, string | undefined>) {
    const activePanel = POSTER_PANELS.find(({ key }) => key === options.panel)?.key;
    this.setData({
      dateKey: options.date || todayKey(),
      isCreating: options.flow === 'create',
      ...(activePanel ? { activePanel } : {}),
    });
    wx.hideShareMenu();
  },

  previewReady: false,
  previewVisible: false,
  previewJob: 0,
  previewCanvasGeneration: 0,
  previewCanvasNeedsReset: false,
  previewMayReopen: false,
  previewReopening: false,

  onReady() {
    this.previewReady = true;
    if (this.previewVisible) this.refresh();
  },

  onShow() {
    const ui = localeUi();
    const previous = this.data.locale;
    if (ui.locale !== previous) {
      this.setData({
        ...ui,
        exportError: translateNotice(this.data.exportError, previous, ui.locale),
        previewError: translateNotice(this.data.previewError, previous, ui.locale),
        photoNotice: translateNotice(this.data.photoNotice, previous, ui.locale),
      });
    }
    wx.setNavigationBarTitle?.({ title: ui.m.posterPreview });
    this.previewVisible = true;
    if (this.previewReady && !this.data.exporting && !this.data.sharing) this.refresh(true);
  },

  onHide() {
    this.previewVisible = false;
    this.previewJob += 1;
    // A native 2D canvas may lose its backing surface while its page is covered.
    this.previewCanvasNeedsReset = true;
    this.previewMayReopen = true;
    this.setData({ previewBusy: false });
  },

  onUnload() {
    this.previewVisible = false;
    this.previewJob += 1;
    this.removePreviewFile(this.data.previewPath);
  },

  removePreviewFile(filePath: string) {
    if (filePath) wx.getFileSystemManager().unlink({ filePath, fail() {} });
  },

  refresh(reusePreview = false) {
    if (!this.previewVisible || this.previewReopening) return;
    const model = buildPosterData(getDayEntry(this.data.dateKey), getGearLibrary());
    const oldPath = this.data.previewPath;
    if (
      reusePreview &&
      model &&
      oldPath &&
      !this.data.previewError &&
      this.data.renderedVersion === this.data.previewVersion &&
      JSON.stringify(model) === JSON.stringify(this.data.model)
    ) {
      return;
    }
    this.setData(
      {
        model,
        zoomed: false,
        strength: model ? filterStrength(model.layout) : 50,
        previewVersion: this.data.previewVersion + 1,
        previewError: '',
        exportError: '',
        lastExportPath: '',
        ...(!model ? { previewPath: '', renderedVersion: -1 } : {}),
      },
      () => void this.renderPreview(),
    );
    if (!model) this.removePreviewFile(oldPath);
  },

  retryPreview() {
    this.previewCanvasNeedsReset = true;
    this.refresh();
  },

  reopenPreview() {
    if (!this.previewVisible || !this.previewMayReopen || this.previewReopening) return false;
    // On iOS a resumed page may never answer the native node query, even after remounting
    // the canvas. Replace only this route, once, to get a fresh page/rendering context.
    this.previewMayReopen = false;
    this.previewReopening = true;
    const { dateKey, activePanel, isCreating } = this.data;
    const flow = isCreating ? '&flow=create' : '';
    const fail = () => {
      this.previewReopening = false;
      if (this.previewVisible) this.setData({ previewError: t('canvasNoResponse') });
    };
    try {
      wx.redirectTo({
        url: `/pages/poster/poster?date=${encodeURIComponent(dateKey)}&panel=${activePanel}${flow}`,
        fail,
      });
      return true;
    } catch {
      fail();
      return false;
    }
  },

  resetPosterCanvas(): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(t('canvasNotReady'))), 1800);
      // The keyed WXML loop must allocate a new native node, not just update an id.
      const id = 'poster-canvas-' + ++this.previewCanvasGeneration;
      this.setData({ canvasInstances: [{ id }] }, () => {
        clearTimeout(timeout);
        resolve();
      });
    });
  },

  openDetails() {
    const {
      previewPath,
      previewVersion,
      renderedVersion,
      previewBusy,
      previewError,
      photoBusy,
      exporting,
      sharing,
    } = this.data;
    if (
      previewPath &&
      previewVersion === renderedVersion &&
      !previewBusy &&
      !previewError &&
      !photoBusy &&
      !exporting &&
      !sharing
    )
      this.setData({ zoomed: true });
  },

  closeDetails() {
    this.setData({ zoomed: false });
  },

  async renderPreview() {
    const { model, previewVersion, previewPath } = this.data;
    if (!this.previewVisible || this.previewReopening || !model || this.data.previewBusy) return;
    const job = ++this.previewJob;
    const ownsJob = () => this.previewVisible && this.previewJob === job;
    const isCurrent = () => ownsJob() && this.data.previewVersion === previewVersion;
    const recovering = this.previewCanvasNeedsReset;
    this.previewCanvasNeedsReset = false;
    this.setData({ previewBusy: true, previewError: '' });
    try {
      for (let attempt = 0; attempt < (recovering ? 2 : 1) && isCurrent(); attempt++) {
        try {
          if (recovering) await this.resetPosterCanvas();
          if (!isCurrent()) return;
          const canvas = await this.getPosterCanvas();
          if (!isCurrent()) return;
          const result = await drawPoster(canvas, model, isCurrent);
          if (!result || !isCurrent()) return;
          const filePath = await this.canvasToFile(canvas);
          if (!isCurrent()) {
            if (this.data.previewPath !== filePath) this.removePreviewFile(filePath);
            return;
          }
          this.setData({
            previewPath: filePath,
            renderedVersion: previewVersion,
            photoNotice: result.photoError ? t('photoFallback') : '',
          });
          if (previewPath !== filePath) this.removePreviewFile(previewPath);
          return;
        } catch (error) {
          if (!isCurrent()) return;
          this.previewCanvasNeedsReset = true;
          if (error instanceof PosterCanvasQueryTimeout && this.reopenPreview()) return;
          if (recovering && attempt === 0) {
            this.previewCanvasNeedsReset = false;
            continue;
          }
          this.setData({
            previewError:
              model.layout.photoFilter !== 'film' && error instanceof Error
                ? error.message
                : t('previewFailed'),
          });
        }
      }
    } finally {
      if (ownsJob()) {
        this.setData({ previewBusy: false });
        if (previewVersion !== this.data.previewVersion && this.data.model)
          void this.renderPreview();
      }
    }
  },

  choosePanel(event: WechatMiniprogram.BaseEvent) {
    const { panel } = event.currentTarget.dataset;
    if (POSTER_PANELS.some(({ key }) => key === panel) && panel !== this.data.activePanel) {
      // Toggling from the native scroll view rather than the whole page keeps preview stable.
      this.setData({ activePanel: panel as PosterPanel });
    }
  },

  chooseRatio(event: WechatMiniprogram.BaseEvent) {
    const layout = this.data.model?.layout;
    const ratio = POSTER_RATIOS.find((r) => r === event.currentTarget.dataset.ratio);
    if (layout && ratio && ratio !== (layout.ratio ?? '3:4'))
      this.updateLayout({ ...layout, ratio });
  },
  chooseFilter(event: WechatMiniprogram.BaseEvent) {
    const layout = this.data.model?.layout;
    const filter = PHOTO_FILTERS.find((f) => f === event.currentTarget.dataset.filter);
    if (filter === 'film' && !this.data.model?.photo) return;
    if (layout && filter && filter !== (layout.photoFilter ?? 'original'))
      this.updateLayout({ ...layout, photoFilter: filter });
  },
  changeStrength(event: WechatMiniprogram.CustomEvent<{ value: number }>) {
    const layout = this.data.model?.layout;
    const value = event.detail.value;
    if (
      layout?.photoFilter &&
      layout.photoFilter !== 'original' &&
      layout.photoFilter !== 'film' &&
      Number.isInteger(value) &&
      value >= 0 &&
      value <= 100 &&
      value !== filterStrength(layout)
    )
      this.updateLayout({
        ...layout,
        strengths: { ...layout.strengths, [layout.photoFilter]: value },
      });
  },
  toggleAttribution() {
    const layout = this.data.model?.layout;
    if (layout) this.updateLayout({ ...layout, showAttribution: !layout.showAttribution });
  },

  toggleMetric(event: WechatMiniprogram.BaseEvent) {
    if (this.data.exporting || this.data.sharing || this.data.photoBusy) return;
    const key = event.currentTarget.dataset.key as PosterMetric;
    const options = this.data.model?.options;
    if (!options?.some((option) => option.key === key && option.value)) return;
    const selected = options.filter((option) =>
      option.key === key ? !option.selected : option.selected,
    );
    savePosterMetrics(
      this.data.dateKey,
      selected.map((option) => option.key),
    );
    this.refresh();
  },

  updateLayout(layout: PosterLayout) {
    if (this.data.exporting || this.data.sharing || this.data.photoBusy) return;
    savePosterLayout(this.data.dateKey, layout);
    this.refresh();
  },

  chooseCorner(event: WechatMiniprogram.BaseEvent) {
    const { block, corner } = event.currentTarget.dataset as Record<string, unknown>;
    const layout = this.data.model?.layout;
    if (!layout || !isPosterCorner(corner) || (block !== 'runCorner' && block !== 'gearCorner'))
      return;
    if (layout[block] !== corner) this.updateLayout(movePosterBlock(layout, block, corner));
  },

  chooseBrandMode(event: WechatMiniprogram.BaseEvent) {
    const { mode } = event.currentTarget.dataset;
    const layout = this.data.model?.layout;
    if (layout && isPosterBrandMode(mode) && mode !== layout.brandMode) {
      this.updateLayout({ ...layout, brandMode: mode });
    }
  },

  toggleGearDetail(event: WechatMiniprogram.BaseEvent) {
    const { field } = event.currentTarget.dataset as Record<string, unknown>;
    const layout = this.data.model?.layout;
    if (layout && (field === 'showGearIcon' || field === 'showGearName')) {
      this.updateLayout({ ...layout, [field]: !layout[field] });
    }
  },

  openGear() {
    wx.navigateTo({ url: `/pages/gear/gear?date=${this.data.dateKey}&from=poster` });
  },

  chooseFromAlbum() {
    void this.pickPhoto('album');
  },

  takePhoto() {
    void this.pickPhoto('camera');
  },

  /**
   * 选图 / 拍照 → 裁剪 → 落盘 → 记录路径。
   * 隐私授权前置在这里，和保存相册共用同一条链路（见 utils/privacy.ts）。
   */
  async pickPhoto(source: 'album' | 'camera') {
    if (this.data.photoBusy || this.data.exporting || this.data.sharing) {
      return;
    }
    this.setData({ photoBusy: true, photoNotice: '' });

    // 与保存相册共用同一条前置授权链路（services/privacy.ts）
    const privacy = await ensurePrivacyAuthorize();
    if (privacy === 'denied') {
      this.setData({ photoBusy: false });
      this.showPrivacyGuide('privacyPhoto');
      return;
    }
    if (privacy === 'unconfigured') {
      // eslint-disable-next-line no-console -- 开发期错误要留一条可检索的日志
      console.error('[poster] 隐私保护指引未配置，配图功能不可用。');
      this.setData({ photoBusy: false, photoNotice: t('photoUnavailable') });
      return;
    }

    try {
      const tempFilePath = await this.chooseMediaTempFile(source);
      const croppedPath = await this.cropToSlot(tempFilePath);
      await commitDayPhoto(this.data.dateKey, croppedPath);
      this.setData({ photoBusy: false, photoNotice: '' });
      this.refresh();
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'PHOTO_CANCEL') {
        // 用户自己取消的，不提示、不报错
        this.setData({ photoBusy: false });
        return;
      }
      if (code === 'PHOTO_DENIED') {
        this.setData({ photoBusy: false });
        this.showPhotoPermissionGuide(source);
        return;
      }
      this.setData({
        photoBusy: false,
        photoNotice: code || t('photoFailed'),
      });
    }
  },

  chooseMediaTempFile(source: 'album' | 'camera'): Promise<string> {
    return new Promise((resolve, reject) => {
      wx.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sourceType: [source],
        sizeType: ['compressed'],
        success: (res) => {
          const file = res.tempFiles && res.tempFiles[0];
          if (file && file.tempFilePath) {
            resolve(file.tempFilePath);
            return;
          }
          reject(new Error(t('photoMissing')));
        },
        fail: (error) => {
          const failure = classifyChooseFailure(error.errMsg);
          if (failure === 'cancelled') {
            reject(new Error('PHOTO_CANCEL'));
            return;
          }
          if (failure === 'permissionDenied') {
            reject(new Error('PHOTO_DENIED'));
            return;
          }
          reject(new Error(t('albumOpenFailed')));
        },
      });
    });
  },

  /** 固定裁成槽位比例；用户取消直接结束，裁剪本身失败则用原图（导出仍按 cover 裁切） */
  cropToSlot(tempFilePath: string): Promise<string> {
    if (!wx.canIUse('cropImage')) {
      return Promise.resolve(tempFilePath);
    }
    return new Promise((resolve, reject) => {
      wx.cropImage({
        src: tempFilePath,
        cropScale: PHOTO_CROP_SCALE,
        success: (res) => resolve(res.tempFilePath || tempFilePath),
        fail: (error) => {
          const failure = classifyChooseFailure(error.errMsg);
          if (failure === 'cancelled') {
            reject(new Error('PHOTO_CANCEL'));
            return;
          }
          if (failure === 'permissionDenied') {
            reject(new Error('PHOTO_DENIED'));
            return;
          }
          console.warn('[poster] 裁剪失败，使用原图并交给导出的 cover 裁切', error.errMsg);
          resolve(tempFilePath);
        },
      });
    });
  },

  removePhoto() {
    if (this.data.photoBusy || this.data.exporting || this.data.sharing) return;
    removeDayPhoto(this.data.dateKey);
    this.refresh();
  },

  getPosterCanvas(): Promise<WechatMiniprogram.Canvas> {
    return new Promise((resolve, reject) => {
      const id = this.data.canvasInstances[0].id;
      let settled = false;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let queryCount = 0;
      const finish = (node?: WechatMiniprogram.Canvas, error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (retry !== undefined) clearTimeout(retry);
        if (node) resolve(node);
        else reject(error ?? new Error(t('canvasNoResponse')));
      };
      const timeout = setTimeout(() => finish(undefined, new PosterCanvasQueryTimeout()), 1800);
      const query = () => {
        if (settled || !this.previewVisible || this.data.canvasInstances[0].id !== id) {
          finish();
          return;
        }
        queryCount++;
        try {
          wx.createSelectorQuery()
            .select('#' + id)
            .fields({ node: true, size: true })
            .exec((res) => {
              if (settled) return;
              const node = res?.[0]?.node as WechatMiniprogram.Canvas | undefined;
              if (node) finish(node);
              // The native surface may join the render tree after setData's callback on return.
              else if (queryCount < 4) retry = setTimeout(query, 80 * 2 ** (queryCount - 1));
              else finish();
            });
        } catch {
          finish();
        }
      };
      query();
    });
  },

  canvasToFile(canvas: WechatMiniprogram.Canvas): Promise<string> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        reject(new Error(t('posterFailed')));
      };
      const timeout = setTimeout(fail, 3500);
      try {
        wx.canvasToTempFilePath({
          canvas,
          width: canvas.width,
          height: canvas.height,
          destWidth: canvas.width,
          destHeight: canvas.height,
          fileType: 'png',
          success: ({ tempFilePath }) => {
            if (settled) {
              if (this.data.previewPath !== tempFilePath) this.removePreviewFile(tempFilePath);
              return;
            }
            settled = true;
            clearTimeout(timeout);
            resolve(tempFilePath);
          },
          fail,
        });
      } catch (_error) {
        fail();
      }
    });
  },

  saveToAlbum(filePath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      wx.saveImageToPhotosAlbum({
        filePath,
        success: () => resolve(),
        fail: (error) => {
          // 判定顺序见 utils/save-failure.ts：未配置指引 → 隐私未同意 → 相册被拒 → 取消
          const failure = classifySaveFailure(error.errMsg);
          if (failure === 'UNKNOWN') {
            reject(new Error(t('albumSaveFailed')));
            return;
          }
          reject(new Error(failure));
        },
      });
    });
  },

  showPermissionGuide() {
    this.setData({ exporting: false });
    wx.showModal({
      title: t('albumPermissionTitle'),
      content: t('albumPermissionBody'),
      confirmText: t('openSettings'),
      cancelText: t('later'),
      success: (res) => {
        if (res.confirm) {
          wx.openSetting({});
        }
      },
    });
  },

  showPhotoPermissionGuide(source: 'album' | 'camera') {
    this.setData({ exporting: false, photoBusy: false });
    wx.showModal({
      title: t(source === 'camera' ? 'cameraPermissionTitle' : 'albumPermissionTitle'),
      content: t(source === 'camera' ? 'cameraPermissionBody' : 'photoPermissionBody'),
      confirmText: t('openSettings'),
      cancelText: t('later'),
      success: (res) => {
        if (res.confirm) {
          wx.openSetting({});
        }
      },
    });
  },

  /**
   * 隐私被拒：不再跳「去设置」（设置页里没有隐私协议开关），
   * 只给「查看指引」并提示可用的替代出口。
   */
  showPrivacyGuide(action: 'privacyPhoto' | 'privacySave') {
    this.setData({ exporting: false, photoBusy: false });
    wx.showModal({
      title: t('privacyTitle'),
      content: t(action),
      confirmText: t('readPolicy'),
      cancelText: t('later'),
      success: (res) => {
        if (res.confirm) {
          wx.openPrivacyContract({});
        }
      },
    });
  },

  /** 指引未配置/未生效是开发期错误：只记日志 + 中性提示，不引导用户去设置页 */
  showPrivacyConfigError() {
    // eslint-disable-next-line no-console -- 开发期错误要留一条可检索的日志
    console.error(
      '[poster] 隐私保护指引未配置或未生效，保存到相册不可用。请检查公众平台「用户隐私保护指引」。',
    );
    this.setData({ exportError: t('saveUnavailable') });
  },

  /** 记录本次失败原因，供自动化验收读取，UI 不使用 */
  recordSaveFailure(failure: SaveFailure) {
    this.setData({ exporting: false, saveFailure: failure });
  },

  /** 四类已知失败各走一条降级路径，隐私类不会再被送去相册设置页 */
  handleSaveFailure(failure: AlbumSaveFailure) {
    this.recordSaveFailure(failure);
    if (failure === 'PRIVACY_DENIED') {
      this.showPrivacyGuide('privacySave');
      return;
    }
    if (failure === 'PRIVACY_NOT_CONFIGURED') {
      this.showPrivacyConfigError();
      return;
    }
    if (failure === 'ALBUM_DENIED') {
      this.showPermissionGuide();
      return;
    }
    wx.showToast({ title: t('saveCancelled'), icon: 'none' });
  },

  /** 供自动化验收读取导出结果，UI 不使用 */
  getExportPreview(): string {
    const filePath = this.data.lastExportPath;
    if (!filePath) {
      throw new Error(t('missingExport'));
    }
    return String(wx.getFileSystemManager().readFileSync(filePath, 'base64'));
  },

  /**
   * 供自动化验收注入一张配图：写到本地用户目录并返回路径。
   * 落盘与记录链路由后续的「从相册选择」按钮继续走，测试里用 mock 把
   * `chooseMedia` / `cropImage` 指回这个文件。
   */
  stagePhotoFixture(base64: string): string {
    const dir = `${wx.env.USER_DATA_PATH}/photos`;
    try {
      wx.getFileSystemManager().mkdirSync(dir, true);
    } catch (_error) {
      // 目录已存在
    }
    const filePath = `${dir}/fixture-${Date.now()}.png`;
    wx.getFileSystemManager().writeFileSync(filePath, base64, 'base64');
    return filePath;
  },

  async savePoster() {
    if (
      this.data.exporting ||
      this.data.sharing ||
      this.data.photoBusy ||
      this.data.previewBusy ||
      this.data.renderedVersion !== this.data.previewVersion ||
      !this.data.previewPath
    ) {
      return;
    }
    const filePath = this.data.previewPath;
    this.setData({
      exporting: true,
      exportError: '',
      lastExportPath: '',
      saveFailure: '',
    });

    // 保存前先确认隐私授权，以便区分隐私指引和相册权限。
    const privacy = await ensurePrivacyAuthorize();
    if (privacy === 'denied') {
      this.handleSaveFailure('PRIVACY_DENIED');
      return;
    }
    if (privacy === 'unconfigured') {
      this.handleSaveFailure('PRIVACY_NOT_CONFIGURED');
      return;
    }

    try {
      this.setData({ lastExportPath: filePath });
      await this.saveToAlbum(filePath);
      this.setData({ exporting: false });
      wx.showToast({ title: t('savedToAlbum'), icon: 'success' });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (isAlbumSaveFailure(message)) {
        this.handleSaveFailure(message);
        return;
      }
      this.recordSaveFailure('EXPORT_FAILED');
      this.setData({ exportError: message || t('saveFailedHint') });
      wx.showToast({ title: t('saveFailed'), icon: 'none' });
    }
  },

  sharePoster() {
    const {
      previewPath,
      previewBusy,
      photoBusy,
      exporting,
      sharing,
      renderedVersion,
      previewVersion,
    } = this.data;
    if (
      !previewPath ||
      previewBusy ||
      renderedVersion !== previewVersion ||
      photoBusy ||
      exporting ||
      sharing
    )
      return;
    if (!wx.canIUse('showShareImageMenu')) {
      this.showShareFallback();
      return;
    }
    this.setData({ sharing: true, exportError: '' });
    wx.showShareImageMenu({
      path: previewPath,
      fail: ({ errMsg }) => {
        if (!errMsg?.toLowerCase().includes('cancel')) {
          this.showShareFallback();
        }
      },
      complete: () => this.setData({ sharing: false }),
    });
  },

  showShareFallback() {
    this.setData({ exportError: t('shareByAlbum') });
  },

  goEdit() {
    const from = this.data.model ? '&from=poster' : '';
    wx.navigateTo({ url: `/pages/run-edit/run-edit?date=${this.data.dateKey}${from}` });
  },
});
