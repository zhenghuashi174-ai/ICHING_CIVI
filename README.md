# 《易經與文明》期刊网

[创刊号中文预览](https://zhenghuashi174-ai.github.io/ICHING_CIVI/latest-articles.html?lang=zh) · [English preview](https://zhenghuashi174-ai.github.io/ICHING_CIVI/latest-articles.html)

网站源码在 `codex/journal-inaugural-issue`。独立 GitHub Pages 预览由 `codex/website-preview` 提供。正式站的配置与数据独立管理。

## 创刊号

“最新文章”按卷内顺序展示创刊词、目录和 12 篇正文。目录保留印刷题名、作者与起始页。卡片展示各篇原稿的题名、署名、页码和已提供的摘要。中英文界面共用每一篇的原版 PDF。过刊浏览由独立的归档状态控制。

## 网站开发

使用 Node.js 24。在项目根目录运行以下命令。

```sh
node --test tests/content-client-resume.test.mjs
node scripts/build-assets.mjs
```

构建在 `.wrangler/public` 生成五个页面、样式表和两个脚本。`src/index.ts` 通过只读 `CONTENT` 服务获取公开内容和文件。运行这个版本需要单独配置内容服务。仓库中的 `wrangler.jsonc` 未绑定正式资源。根目录的旧文章清单和论文目录仅作历史材料，构建不会复制它们。

## 生成独立预览

在本机已启动公开内容预览的情况下，运行 `node scripts/build-pages.mjs 15 14`。两个参数分别是已核对的内容版本和预期条目总数。工具只从本机 8017 端口的公开接口读取指定版本，检查卷次、顺序、文件和重复项，生成独立目录 `.wrangler/pages-15`。同名目录存在时会停止。

静态预览可以直接从目录提供服务，无需管理接口。它使用专属的只读内容模块和相对文件路径，适配 GitHub Pages 的项目子目录。导出不触发发布。更新预览分支前请核对公开范围、文件清单、旧链接的保留状态及中英文显示效果。
