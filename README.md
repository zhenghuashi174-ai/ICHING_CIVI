# 《易經與文明》期刊网

[创刊号中文预览](https://zhenghuashi174-ai.github.io/ICHING_CIVI/latest-articles.html?lang=zh) · [English preview](https://zhenghuashi174-ai.github.io/ICHING_CIVI/latest-articles.html)

网站源码在 `codex/journal-inaugural-issue`。独立 GitHub Pages 预览由 `codex/website-preview` 提供。正式站的配置与数据独立管理。

## 创刊号

“最新文章”按卷内顺序展示创刊词、目录和 12 篇正文。中文版展示繁体《創刊詞》，英文版使用《Founding Statement》原文，英文稿保存在 `latest-articles.html` 的同名创刊词模板中。目录保留印刷题名、作者与起始页，点击题名可前往正文卡片。创刊词和目录不显示操作按钮。12 篇正文保留原版 PDF 入口，卡片不显示刊发日期和页码范围。

六篇论文沿用原稿摘要。张文智一文的中文卡片按目录使用繁体题名，署名和摘要也统一为繁体，PDF 保留原稿。两篇导读、三封信和科温原文的双语内容简介在 `site.js` 的 `readingNotes` 中，按文章标识匹配。只有已列入最新文章且未提供摘要的条目才显示对应简介。过刊浏览由独立的归档状态控制。

## 网站开发

使用 Node.js 24。在项目根目录运行以下命令。

```sh
node --test tests/content-client-resume.test.mjs
node scripts/build-assets.mjs
```

构建在 `.wrangler/public` 生成五个页面、样式表和两个脚本。`src/index.ts` 通过只读 `CONTENT` 服务获取公开内容和文件。运行这个版本需要单独配置内容服务。仓库中的 `wrangler.jsonc` 未绑定正式资源。根目录的旧文章清单和论文目录仅作历史材料，构建不会复制它们。

## 生成独立预览

在本机已启动公开内容预览的情况下，运行 `node scripts/build-pages.mjs 17 14`。两个参数分别是已核对的内容版本和预期条目总数。工具只从本机 8017 端口的公开接口读取指定版本，检查卷次、顺序、文件和重复项，生成独立目录 `.wrangler/pages-17`。同名目录存在时会停止。

每次导出后，用工具输出的 `Journal QR entry` 相对地址制作期刊网预览码，保留版本和语言参数。站内导航沿用同一版本。打开带有当前版本号的「最新文章」时，页面会在本次会话内尝试刷新此前三个期刊网扫码入口的缓存，保留同域其他项目的数据。

静态预览可以直接从目录提供服务，无需管理接口。它使用专属的只读内容模块和相对文件路径，适配 GitHub Pages 的项目子目录。导出不触发发布。更新预览分支前请核对公开范围、文件清单、旧链接的保留状态及中英文显示效果。
