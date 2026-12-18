import { t } from '../i18n/index';
/** 只引导用户操作，不读取系统文件或上传运动数据。 */
export function showFitGuide(): void {
  wx.showModal({
    title: t('fitGuide'),
    content: [t('fitModalStep1'), t('fitModalStep2'), t('fitModalStep3')].join('\n\n'),
    confirmText: t('gotIt'),
    showCancel: false,
  });
}
