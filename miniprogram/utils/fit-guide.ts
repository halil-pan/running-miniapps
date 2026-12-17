/** 只引导用户操作，不读取系统文件或上传运动数据。 */
export function showFitGuide(): void {
  wx.showModal({
    title: 'FIT 从哪来？',
    content: [
      '1. 在运动 App 打开这一次运动记录，找到「导出」或「分享」，选择 FIT 格式。',
      '2. 如果文件已存到手机，打开文件的分享菜单，发到微信「文件传输助手」。',
      '3. 回到小程序点「导入 FIT」，从文件传输助手的聊天中选取该 .fit 文件。',
    ].join('\n\n'),
    confirmText: '知道了',
    showCancel: false,
  });
}
