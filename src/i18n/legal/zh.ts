import type { LegalLocaleBundle, LegalSection } from '../types';

function makeSections(prefix: 'privacy' | 'terms'): LegalSection[] {
  if (prefix === 'privacy') {
    return [
      { id: 'section-1', title: '1. 适用范围与控制方', paragraphs: ['BLACK BOX Technology 仅在 accounts.bbtech.cloud 上运营独立的统一身份认证与会话安全管理门户。'] },
      { id: 'section-2', title: '2. 设立状态与治理', paragraphs: ['BLACK BOX Technology 目前处于正式设立流程中 (ESTABLISHMENT IN PROCESS)，所有隐私与安全机制均已上线执行。'] },
      { id: 'section-3', title: '3. 通过 OAuth 收集的信息', paragraphs: ['仅支持 Google、Facebook 和 GitHub 无密码登录，仅收集已验证的主邮箱、提供商 ID、显示名称和公开头像链接。'], bullets: ['不收集或存储任何密码。', '未验证邮箱的登录将被自动拒绝。'] },
      { id: 'section-4', title: '4. 规范邮箱统一与自动关联', paragraphs: ['相同已验证规范邮箱（如 googlemail.com 自动规范化为 gmail.com）会自动关联到同一个 BLACK BOX 账号。'] },
      { id: 'section-5', title: '5. 会话、设备与浏览器遥测', paragraphs: ['每次登录均记录 IP 地址、操作系统、浏览器、设备类型、过期时间以及用于安全限制的客户端签名。'] },
      { id: 'section-6', title: '6. 零隐私公开主页', paragraphs: ['/{username} 页面仅公开显示名称、@username 与更新时间，不泄露邮箱或安全数据。'] },
      { id: 'section-7', title: '7. 独立账号门户访问', paragraphs: ['BLACK BOX Accounts 仅作为 accounts.bbtech.cloud 上的独立账号门户运行，身份状态与会话控制在当前域名内隔离。'] },
      { id: 'section-8', title: '8. 身份认证状态与本地存储', paragraphs: ['登录状态与令牌生命周期完全由官方 Firebase Authentication SDK 管理；本地存储仅保存语言、主题及安全限制所需客户端标识。'] },
      { id: 'section-9', title: '9. 安全限制与审计日志', paragraphs: ['封禁设备或浏览器后将保留客户端签名直至解除封禁；审计日志自动脱敏所有敏感令牌。'] },
      { id: 'section-10', title: '10. 用户名保留机制', paragraphs: ['更换 @username 后，原用户名将永久为您独占保留。'] },
      { id: 'section-11', title: '11. 账号删除', paragraphs: ['在 15 分钟内重新验证并输入 "DELETE" 即可永久删除账号及其关联数据。'] },
      { id: 'section-12', title: '12. 政策更新', paragraphs: ['重大变更将在本页面发布并更新生效日期。'] },
      { id: 'section-13', title: '13. 联系方式', paragraphs: ['请联系 support@bbtech.cloud 或 +20 01275685610。'] },
    ];
  }
  return [
    { id: 'section-1', title: '1. 条款接受', paragraphs: ['使用 BLACK BOX Accounts 即表示您同意本使用条款及隐私政策。'] },
    { id: 'section-2', title: '2. 运营声明', paragraphs: ['本平台由处于正式设立中的 BLACK BOX Technology 运营 (ESTABLISHMENT IN PROCESS)。'] },
    { id: 'section-3', title: '3. 资格与验证', paragraphs: ['访问需拥有经过主邮箱验证的 Google、Facebook 或 GitHub 账号。'] },
    { id: 'section-4', title: '4. 统一账号归属', paragraphs: ['相同规范已验证邮箱的社交登录将映射到同一统一账号。'] },
    { id: 'section-5', title: '5. 公开用户名', paragraphs: ['用户名需符合 3–30 字符规范且不得冒用他人或使用系统保留字。'] },
    { id: 'section-6', title: '6. 账号控制', paragraphs: ['您可直接在 BLACK BOX Accounts 中管理显示名称、公开用户名、关联的社交身份及安全设置。'] },
    { id: 'section-7', title: '7. 会话与自服务封禁', paragraphs: ['您可随时登出单个会话、全部设备或封禁特定浏览器与设备。'] },
    { id: 'section-8', title: '8. 可接受使用准则', paragraphs: ['禁止绕过来源或认证保护、重放已吊销令牌或未授权抓取接口数据。'] },
    { id: 'section-9', title: '9. 暂停或终止', paragraphs: ['发现自动化滥用、欺诈或安全篡改时我们可能暂停或终止访问。'] },
    { id: 'section-10', title: '10. 主动删除账号', paragraphs: ['通过安全设置确认删除后，账号数据将立即且不可逆地清除。'] },
    { id: 'section-11', title: '11. 服务可用性', paragraphs: ['本服务按“现状”及“可用”状态提供。'] },
    { id: 'section-12', title: '12. 责任限制', paragraphs: ['BLACK BOX Technology 不对第三方 OAuth 提供商故障造成的间接损失承担责任。'] },
    { id: 'section-13', title: '13. 支持联系', paragraphs: ['如有疑问请联系 support@bbtech.cloud 或 +20 01275685610。'] },
  ];
}

export const zhLegal: LegalLocaleBundle = {
  privacyPolicy: {
    title: '隐私政策',
    subtitle: 'BLACK BOX Technology 如何在 BLACK BOX Accounts 中收集、统一和保护身份数据。',
    effectiveDateLabel: '生效日期',
    effectiveDate: '2026年12月2日',
    lastUpdatedLabel: '最后更新',
    lastUpdated: '2026年12月2日',
    tocTitle: '目录',
    sections: makeSections('privacy'),
  },
  termsOfUse: {
    title: '使用条款',
    subtitle: '规范 BLACK BOX Accounts 统一身份访问、会话控制与账号安全的规则。',
    effectiveDateLabel: '生效日期',
    effectiveDate: '2026年12月2日',
    lastUpdatedLabel: '最后更新',
    lastUpdated: '2026年12月2日',
    tocTitle: '目录',
    sections: makeSections('terms'),
  },
};
