<div align="center">  
  <img src="./icon.png" width="100" height="100" alt="Notion Formula Auto Conversion">  
  <h1>Notion Formula Auto Conversion</h1>  
</div>

<p align="center">  
  <a href="https://raw.githubusercontent.com/teressalodas/Notion-Formula-Auto-Conversion/main/Notion-Formula-Auto-Conversion.user.js">  
    <img src="https://img.shields.io/badge/GitHub-Install%20Script-red?style=for-the-badge&logo=github" alt="Install Script" />
  </a>  
  <a href="./LICENSE">  
    <img src="https://img.shields.io/badge/License-Apache%202.0-blue.svg?style=for-the-badge" alt="License: Apache License 2.0" />  
  </a>  
</p>

<p align="center"><a href="./README.md">简体中文</a> | English</p>

One-click conversion of plain-text LaTeX formulas pasted into Notion into native formula blocks or inline equations. It automatically decides between block-level and inline, takes over `Ctrl+Shift+E`, supports three scopes — selection, current line, and whole document — and shows a minimal capsule progress indicator at the top of the page.

## Install

After installing Violentmonkey / Tampermonkey, click **[Install Script](https://raw.githubusercontent.com/teressalodas/Notion-Formula-Auto-Conversion/main/Notion-Formula-Auto-Conversion.user.js)** and confirm.

## Supported Syntax

| Syntax | Result | 
| ----- | ----- | 
| `$$...$$` / `\[...\]` | Block-level formula | 
| `$...$` / `\(...\)` | Inline formula | 

* Block-level conversion applies only when the formula occupies its own paragraph; otherwise it falls back to inline to keep layout intact. Multiline `$$` / `\[` blocks split across paragraphs are merged automatically.

* Automatically skips fenced code blocks, inline code, escaped delimiters (`\$`), and common currency amounts (e.g., `$10` to `$20`).

## Usage

**Auto-Convert on Paste (Recommended)**

Click the Copy button in your AI chat to copy raw Markdown, then press `Ctrl+V` (Mac: `Cmd+V`) directly in Notion. The script normalizes LaTeX delimiters into Notion's native format before paste so Notion renders all formulas and formatting in one pass. Internal Notion block copies and image pastes are untouched.

**Shortcut Fallback**

For plain-text formulas already on a page, select a scope and press `Ctrl+Shift+E` (Mac: `Cmd+Shift+E`). With a selection, only formulas inside the selection are processed; with the cursor on a formula line, only that line; otherwise the whole document body. Press `Esc` anytime to stop; any failed item automatically rolls back to its original text.

## Privacy

The script runs only on `www.notion.so`, `*.notion.site`, `app.notion.com`, and `www.notion.com`. All processing happens locally in your browser — it makes no network requests, transmits none of your notes or clipboard data, and stores nothing locally.

## About

- The author is a member of the [LINUX DO](https://linux.do) community — thanks for the recognition and support.
- Found an issue? Submit it [here](https://github.com/teressalodas/Notion-Formula-Auto-Conversion/issues). PRs and Stars are welcome.
- Please follow Notion's Terms of Service.

## License

[Apache License 2.0](./LICENSE)
