<div align="center">  
  <img src="./icon.png" width="100" height="100" alt="Notion Formula Auto Conversion">  
  <h1>Notion Formula Auto Conversion</h1>  
</div>

<p align="center">  
  <a href="https://raw.githubusercontent.com/teressalodas/Notion-Formula-Auto-Conversion/main/Notion-Formula-Auto-Conversion.user.js">  
    <img src="https://img.shields.io/badge/GitHub-%E5%AE%89%E8%A3%85%E8%84%9A%E6%9C%AC-red?style=for-the-badge&logo=github" alt="安装脚本" />
  </a>  
  <a href="./LICENSE">  
    <img src="https://img.shields.io/badge/License-Apache%202.0-blue.svg?style=for-the-badge" alt="License: Apache License 2.0" />  
  </a>  
</p>

<p align="center">简体中文 | <a href="./README.en.md">English</a></p>

把从 ChatGPT、Gemini、DeepSeek 等 AI 工具复制的内容粘贴进 Notion 时，自动将 LaTeX 公式转为 Notion 原生格式并一步渲染；同时保留 Ctrl+Shift+E 快捷键，支持对页面中已有的纯文本公式按选区、当前行或全文档一键转换，顶部胶囊实时提示状态。

## 安装

装好 Violentmonkey / Tampermonkey 后，点击 **[安装脚本](https://raw.githubusercontent.com/teressalodas/Notion-Formula-Auto-Conversion/main/Notion-Formula-Auto-Conversion.user.js)** 并确认即可。

## 支持的写法

| 写法 | 转换结果 |
| --- | --- |
| `$$...$$` / `\[...\]` | 块级公式 |
| `$...$` / `\(...\)` | 行内公式 |

- 块级公式只在「独占一个段落」时生效，否则自动退回行内，保证位置不错乱；支持合并被 Notion 拆成多行的 `$$` / `\[` 块级公式。
- 自动保护代码块、行内代码、转义符（`\$`）及常见货币金额（如 `$10` 到 `$20`），避免误转换。

## 用法

**粘贴自动转换（推荐）**

在 AI 对话页面点击「复制」按钮复制 Markdown，直接在 Notion 中 `Ctrl+V`（Mac：`Cmd+V`）。脚本会在粘贴瞬间将公式统一转为 Notion 原生格式，交由 Notion 原生解析器一次性渲染，不影响 Notion 内部块复制和图片粘贴。

**快捷键补救**

针对页面中已存在的纯文本公式，选好范围后按 `Ctrl+Shift+E`（Mac：`Cmd+Shift+E`）。有选区仅处理选区内的公式；光标停在公式行处理当前行；其余情况扫描全文档正文。转换过程中按 `Esc` 可随时中止，单条转换失败会自动回滚保留原文。

## 隐私

脚本仅在 `www.notion.so`、`*.notion.site`、`app.notion.com` 和 `www.notion.com` 内运行，所有格式转换均在本地浏览器完成，不发起网络请求，不外传笔记或剪贴板内容，也不写入本地存储。

## 关于

- 作者为 [LINUX DO](https://linux.do) 社区成员，感谢社区的认可与支持。
- 发现问题欢迎提交 [Issue](https://github.com/teressalodas/Notion-Formula-Auto-Conversion/issues)，也欢迎 PR / Star。
- 请遵守 Notion 的服务条款。

## 许可证

[Apache License 2.0](./LICENSE)
