# 图片压缩到指定大小工具

`yuan-image-compressor` 是 Yuan Tools 的通用图片压缩小工具，核心目标是解决“图片太大，但我只想让它小于某个 KB”的问题。它面向上传网站、在线表单、简历系统、后台系统、公众号素材等场景，支持输入 20KB、100KB、500KB 等目标大小，并尽量在目标大小内保持清晰度。

## SEO 方向

核心关键词：

- 图片压缩
- 在线图片压缩
- 图片压缩到指定大小
- JPG压缩
- PNG压缩
- 图片压缩到100KB

工具页、应用标题、说明文档和后续博客文章都围绕“压缩率不够直观，用户真正需要指定 KB 上限”展开。

## 技术栈

- Svelte + TypeScript + Vite
- Canvas 本地图片处理
- Vitest
- Tauri v2 + Rust Windows 桌面壳

## 核心功能

- 选择或拖拽 JPG、PNG、WebP 图片。
- 输入目标大小，支持 20KB、100KB、500KB 快捷值。
- 自动推荐输出格式，默认优先生成适合控制大小的 JPG/WebP。
- 通过质量搜索和尺寸降级迭代，尽量输出小于目标 KB 的图片。
- 显示原图大小、压缩后大小、节省比例和输出尺寸。
- Web 版和 Windows 桌面版均在本地处理图片，不上传服务器。

## 目录结构

```text
src/          Web UI 和浏览器安全逻辑
src-tauri/    Windows 桌面壳
tests/        单元测试
release/html  Web 静态发布包
release/win   Windows 发布包
```

## 常用命令

```powershell
npm install
npm run test
npm run build
npm run release:web
npm run release:win
```

推荐使用工作区自动化：

```powershell
$env:PYTHONUTF8='1'; python D:\dev\yuan-tools\scripts\yuan_pipeline.py validate-tool --project yuan-image-compressor --slug image-compressor --name 图片压缩到指定大小工具
```

## 发布说明

`README.md` 只保留在项目根目录，不复制到发布目录。`工具使用说明.md` 会复制到 `release/html` 和 `release/win`。

## 隐私说明

图片处理在浏览器或 Tauri WebView 本地完成，不需要后端服务，也不会默认上传用户图片。

## 已知限制

- PNG 的无损特性决定了“保持 PNG 且压到很小”并不总能成功，工具默认会把自动格式转为更适合控体积的 JPG。
- 极小目标值可能需要明显降低分辨率，结果区会提示是否达到目标。
- 当前版本一次处理一张图片，后续可以扩展批量压缩。
