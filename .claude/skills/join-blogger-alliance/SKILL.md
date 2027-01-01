---
name: join-blogger-alliance
description: 帮助博主入驻 Blogger Alliance（博主联盟）：收集并确认博主资料，修改 src/data/bloggerInfo.js，提交分支并向 TUARAN/blogger-alliance 创建 Pull Request。Use when a blogger wants to join 博主联盟 or asks to add their profile to blogger-alliance.
---

# 入驻博主联盟

帮助用户以真实资料入驻 Blogger Alliance，并通过 Pull Request 提交。

仓库：`https://github.com/TUARAN/blogger-alliance`

## 安全与边界

- 只修改 `src/data/bloggerInfo.js`；除非用户明确要求，不要改其他业务文件。
- 不要修改 `data/ledger/`、`private/`、任何金额/结算数据或环境变量。
- 不要伪造数据：没有链接就填 `url: ''`；没有的信息先向用户确认，不要编造粉丝数、头衔、文章或链接。
- 不要把 token、Cookie、密钥写进仓库、提交记录或回复。

## 需要收集的信息

优先从用户消息或用户提供的公开主页中提取；缺失项再向用户追问。

1. 展示名：常用微信名 / 博主名
2. 微信公众号名（可选）：如果和展示名不同，页面会展示为 `展示名（公众号名）`
3. 头像 URL（可选）
4. 一句话介绍（50 字以内，包含主要平台与方向）
5. 粉丝规模：如 `10K+`、`36.5K+`，按各平台合计或用户口径
6. 平台账号列表：平台名 + 主页链接（没有链接就留空）
7. 擅长方向 3-4 个
8. 成就/身份 2-4 条
9. 最近文章/内容方向 3 条

## 修改规范

在 `src/data/bloggerInfo.js` 的 `bloggersData` 数组末尾追加对象：

```js
{
  id: <现有最大 id + 1>,
  name: '展示名',
  avatar: '头像 URL；没有头像时改用 illustration: '/avatars/xxx.webp'',
  introduction: '一句话介绍',
  followers: '10K+',
  socialAccounts: [
    { platform: '微信公众号：公众号名', url: '', icon: '🌏' },
    { platform: 'CSDN', url: 'https://...', icon: '💻' },
    { platform: '掘金', url: 'https://...', icon: '📝' }
  ],
  expandedContent: {
    specialties: ['方向1', '方向2', '方向3'],
    achievements: ['成就1', '成就2'],
    recentPosts: ['文章方向1', '文章方向2', '文章方向3']
  }
}
```

约定：

- `name` 只写展示名（通常为微信名）。公众号名放在 `platform: '微信公众号：<公众号名>'`，页面会自动显示为 `展示名（公众号名）`。
- 平台链接必须真实；没有链接使用 `url: ''`，页面会显示为不可点击按钮。
- 平台名尽量复用现有名称：`掘金`、`CSDN`、`GitHub`、`知乎`、`小红书`、`微信公众号：xxx`、`今日头条`、`51CTO`、`博客园`、`腾讯云开发者社区`、`个人博客`、`X`、`视频号`。
- 常见图标：掘金 `📝`、CSDN `💻`、GitHub `🐙`、知乎 `📚`、小红书 `📕`、公众号 `🌏`、头条 `📰`。
- 如果用户没提供头像，可从 `public/avatars/` 选一个现有 `.webp` 作为 `illustration`，不要留 undefined。

## 执行流程

1. 先读仓库根目录的 `AGENTS.md`，遵守其中规则。
2. Fork 并克隆仓库（如果已有本地 clone 可直接使用）：
   ```bash
   gh repo fork TUARAN/blogger-alliance --clone=true
   # 或
   git clone https://github.com/<你的用户名>/blogger-alliance.git
   ```
3. 创建分支：
   ```bash
   git checkout -b feat/add-blogger-<英文或拼音 slug>
   ```
4. 按上面的规范编辑 `src/data/bloggerInfo.js`。
5. 验证：
   ```bash
   npm install
   npm run build
   ```
   构建必须通过；如仓库存在测试命令也一并运行。
6. 提交并推送：
   ```bash
   git add src/data/bloggerInfo.js
   git commit -m "feat: add new blogger - <展示名>"
   git push origin feat/add-blogger-<slug>
   ```
7. 向主仓库提交 PR：
   ```bash
   gh pr create \
     --repo TUARAN/blogger-alliance \
     --base main \
     --head <你的用户名>:feat/add-blogger-<slug> \
     --title "feat: add new blogger - <展示名>" \
     --body "## 博主信息
   - 名称：
   - 平台与粉丝：
   - 擅长方向：

   ## 说明
   已按 skill 规范补充到 src/data/bloggerInfo.js，并通过 npm run build。"
   ```
8. 把 PR 链接返回给用户，并简要说明修改了哪些信息。

## 异常处理

- 如果 `gh` 未登录或不可用，先提示用户安装/登录 GitHub CLI，或生成分支与 PR 描述让用户手动提交。
- 如果目标分支/文件冲突，基于最新 `main` 重新应用修改后再提交。
- 如果用户只想要简历文本、不想提交 PR，只输出整理后的信息，不要推送代码。
