// ==UserScript==
// @name         Notion Formula Auto Conversion
// @namespace    https://github.com/teressalodas/Notion-Formula-Auto-Conversion
// @version      4.0
// @description  AI 内容粘贴到 Notion 自动转原生公式格式（毫秒级无损渲染）+ Ctrl+Shift+E 存量公式一键补救
// @description:en-US  Auto-convert AI-generated LaTeX to native Notion equation format on paste + Ctrl+Shift+E fallback for existing blocks
// @author       teressalodas
// @homepageURL  https://github.com/teressalodas/Notion-Formula-Auto-Conversion
// @supportURL   https://github.com/teressalodas/Notion-Formula-Auto-Conversion/issues
// @updateURL    https://raw.githubusercontent.com/teressalodas/Notion-Formula-Auto-Conversion/main/Notion-Formula-Auto-Conversion.user.js
// @downloadURL  https://raw.githubusercontent.com/teressalodas/Notion-Formula-Auto-Conversion/main/Notion-Formula-Auto-Conversion.user.js
// @icon         https://raw.githubusercontent.com/teressalodas/Notion-Formula-Auto-Conversion/main/icon.png
// @match        https://www.notion.so/*
// @match        https://*.notion.site/*
// @match        https://app.notion.com/*
// @match        https://www.notion.com/*
// @grant        GM_addStyle
// @license      Apache License 2.0
// ==/UserScript==

(function () {
    'use strict';

    const FORCE_LANG = null;
    const SUPPORTED_LANGS = ['zh', 'en'];
    const IS_MAC = /Mac|iPod|iPhone|iPad/i.test(
        (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || ''
    );

    const I18N = {
        zh: {
            mode: {
                selection: '选区',
                line: '当前行',
                document: '全文档'
            },
            pasted: n => `粘贴已自动转为 Notion 公式格式（${n} 处）`,
            noFormula: '未检测到待转换的公式',
            progress: (mode, done, total) => `[${mode}] 正在转换公式 (${done}/${total})… 按 Esc 中止`,
            finished: (ok, fail) => fail > 0
                ? `转换完成：成功 ${ok} 个，跳过 ${fail} 个（已保留原文）`
                : `转换完成，共处理 ${ok} 个公式`,
            aborted: n => `已中止，已完成 ${n} 个公式`,
            failed: msg => `转换出错: ${msg}`,
            logPrefix: '[Notion Formula Auto Conversion] 转换异常:'
        },
        en: {
            mode: {
                selection: 'Selection',
                line: 'Current line',
                document: 'Whole document'
            },
            pasted: n => `Auto-formatted ${n} formula${n === 1 ? '' : 's'} for Notion on paste`,
            noFormula: 'No formulas found to convert',
            progress: (mode, done, total) => `[${mode}] Converting (${done}/${total})… Esc to stop`,
            finished: (ok, fail) => fail > 0
                ? `Done — ${ok} converted, ${fail} skipped (preserved)`
                : `Done — ${ok} formula${ok === 1 ? '' : 's'} converted`,
            aborted: n => `Stopped — ${n} formula${n === 1 ? '' : 's'} converted`,
            failed: msg => `Conversion failed: ${msg}`,
            logPrefix: '[Notion Formula Auto Conversion] Conversion error:'
        }
    };

    function detectLang() {
        if (FORCE_LANG && SUPPORTED_LANGS.includes(FORCE_LANG)) return FORCE_LANG;

        const candidates = [navigator.language]
            .concat(navigator.languages || [])
            .concat(navigator.userLanguage || [])
            .filter(Boolean);

        for (const tag of candidates) {
            const lower = String(tag).toLowerCase();
            if (lower.startsWith('zh')) return 'zh';
            if (lower.startsWith('en')) return 'en';
        }
        return 'zh';
    }

    const LANG = detectLang();
    const T = I18N[LANG];

    GM_addStyle(`
        #nf-toast {
            position: fixed;
            top: 16px;
            left: 50%;
            transform: translateX(-50%) translateY(-20px);
            z-index: 999999;
            background: rgba(255, 255, 255, 0.96);
            color: #37352f;
            padding: 6px 14px;
            border-radius: 999px;
            font-size: 13px;
            font-weight: 500;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, sans-serif;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(15, 15, 15, 0.06);
            display: flex;
            align-items: center;
            gap: 8px;
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.2s ease, transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
            backdrop-filter: blur(8px);
        }
        .notion-dark-theme #nf-toast {
            background: rgba(37, 37, 37, 0.96);
            color: rgba(255, 255, 255, 0.88);
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.08);
        }
        #nf-toast.visible {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
        }
        #nf-toast-dot {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: #2563eb;
            flex: 0 0 auto;
        }
        #nf-toast.processing #nf-toast-dot {
            animation: nf-pulse 1s infinite ease-in-out;
        }
        #nf-toast.done #nf-toast-dot {
            background: #10b981;
        }
        #nf-toast.warn #nf-toast-dot {
            background: #f59e0b;
        }
        @keyframes nf-pulse {
            0%, 100% { transform: scale(0.85); opacity: 0.5; }
            50% { transform: scale(1.2); opacity: 1; }
        }
    `);

    let isProcessing = false;
    let shouldAbort = false;
    let isSyntheticPaste = false;
    let toastEl, toastTextEl, hideTimer;

    function showToast(text, state = 'processing', autoHideMs = 0) {
        if (!toastEl) {
            toastEl = document.createElement('div');
            toastEl.id = 'nf-toast';
            toastEl.innerHTML = `<span id="nf-toast-dot"></span><span id="nf-toast-text"></span>`;
            document.body.appendChild(toastEl);
            toastTextEl = toastEl.querySelector('#nf-toast-text');
        }
        clearTimeout(hideTimer);
        toastTextEl.textContent = text;
        toastEl.className = `visible ${state}`;

        if (autoHideMs > 0) {
            hideTimer = setTimeout(() => {
                toastEl.classList.remove('visible');
            }, autoHideMs);
        }
    }

    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    async function waitFor(predicate, timeoutMs = 1500, intervalMs = 30) {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
            if (shouldAbort) return null;
            const result = predicate();
            if (result) return result;
            await sleep(intervalMs);
        }
        return predicate() || null;
    }

    // -------------------------------------------------------------------------
    // Core 1: Markdown Pre-processor for Native Notion Paste (Instant & Lossless)
    // -------------------------------------------------------------------------

    function isEscaped(str, idx) {
        let backslashes = 0;
        for (let i = idx - 1; i >= 0 && str[i] === '\\'; i--) {
            backslashes++;
        }
        return backslashes % 2 === 1;
    }

    // Disallow nested/stray delimiters inside each pair so broken "\(\)" or unmatched "\("
    // never swallows subsequent valid formulas in the same paragraph.
    const FORMULA_REGEX = /\$\$((?:(?!\$\$)[\s\S])+?)\$\$|\\\[((?:(?!\\\[|\\\])[\s\S])+?)\\\]|\\\(((?:(?!\\\(|\\\))[\s\S])+?)\\\)|\$(?!\$)([^\$\n]+?)\$/g;

    function parseFormulas(text) {
        const results = [];
        const regex = new RegExp(FORMULA_REGEX.source, 'g');
        let match;

        while ((match = regex.exec(text)) !== null) {
            const startIdx = match.index;
            const fullMatch = match[0];
            const endIdx = startIdx + fullMatch.length;

            if (isEscaped(text, startIdx)) {
                regex.lastIndex = startIdx + 1;
                continue;
            }

            const isDoubleDollar = match[1] !== undefined;
            const isBracketBlock = match[2] !== undefined;
            const isParenInline = match[3] !== undefined;
            const isSingleDollar = match[4] !== undefined;

            const closeDelimPos = (isDoubleDollar || isBracketBlock || isParenInline)
                ? endIdx - 2
                : endIdx - 1;
            if (isEscaped(text, closeDelimPos)) {
                regex.lastIndex = startIdx + 1;
                continue;
            }

            const rawInner = match[1] ?? match[2] ?? match[3] ?? match[4] ?? '';

            if (isSingleDollar) {
                if (/^\s|\s$/.test(rawInner)) {
                    regex.lastIndex = startIdx + 1;
                    continue;
                }
                if (endIdx < text.length && /\d/.test(text[endIdx])) {
                    regex.lastIndex = startIdx + 1;
                    continue;
                }
            }

            const inner = rawInner.trim();
            if (inner) {
                results.push({
                    fullMatch,
                    inner,
                    isBlock: isDoubleDollar || isBracketBlock,
                    isDoubleDollar,
                    index: startIdx,
                    endIndex: endIdx
                });
            }
        }
        return results;
    }

    /**
     * Converts AI-generated Markdown LaTeX into Notion's native Markdown equation format:
     * - Protects fenced code blocks (```...```) and inline code (`...`)
     * - \[...\] on its own line -> $$\n...\n$$ (Notion block equation)
     * - \(...\) and $...$ -> $$...$$ (Notion inline equation)
     * - Normalizes inline $$ ... $$ by trimming stray inner spaces
     */
    function convertMarkdownForNotion(markdown) {
        // Protect fenced code blocks and inline code spans first
        const codePlaceholders = [];
        const protectedText = markdown.replace(/(```[\s\S]*?```|`[^`\n]+`)/g, m => {
            const token = `\uE000CODE_${codePlaceholders.length}\uE001`;
            codePlaceholders.push(m);
            return token;
        });

        const formulas = parseFormulas(protectedText);
        if (formulas.length === 0) {
            return { text: markdown, convertedCount: 0 };
        }

        let convertedCount = 0;
        let out = '';
        let lastPos = 0;

        for (const f of formulas) {
            out += protectedText.slice(lastPos, f.index);

            const beforeLine = protectedText.slice(
                protectedText.lastIndexOf('\n', f.index - 1) + 1,
                f.index
            );
            const nextNewline = protectedText.indexOf('\n', f.endIndex);
            const afterLine = protectedText.slice(
                f.endIndex,
                nextNewline === -1 ? protectedText.length : nextNewline
            );
            const isStandaloneLine = beforeLine.trim() === '' && afterLine.trim() === '';

            let replacement;
            if (f.isBlock && isStandaloneLine) {
                replacement = `$$\n${f.inner}\n$$`;
                if (!f.isDoubleDollar || f.fullMatch !== replacement) {
                    convertedCount++;
                }
            } else {
                // Notion parses $$formula$$ (without outer inner spaces) natively as inline equation
                replacement = `$$${f.inner}$$`;
                if (!f.isDoubleDollar || f.fullMatch !== replacement) {
                    convertedCount++;
                }
            }

            out += replacement;
            lastPos = f.endIndex;
        }
        out += protectedText.slice(lastPos);

        // Restore protected code blocks
        const finalText = out.replace(/\uE000CODE_(\d+)\uE001/g, (_, idx) => codePlaceholders[Number(idx)]);
        return { text: finalText, convertedCount };
    }

    function shouldInterceptPaste(e) {
        if (isSyntheticPaste || isProcessing) return false;
        if (!e.clipboardData) return false;

        const target = e.target;
        if (!target || isInvalidContext(target)) return false;

        const types = Array.from(e.clipboardData.types || []);
        // Never interfere with Notion internal block copy/paste or file/image pastes
        if (types.some(t => t.toLowerCase().includes('notion') || t === 'Files')) {
            return false;
        }

        const plain = e.clipboardData.getData('text/plain');
        if (!plain || !plain.trim()) return false;

        return true;
    }

    document.addEventListener('paste', function (e) {
        if (!shouldInterceptPaste(e)) return;

        const plain = e.clipboardData.getData('text/plain');
        const { text: normalized, convertedCount } = convertMarkdownForNotion(plain);

        // Only hijack paste when we actually normalized at least one LaTeX formula
        if (convertedCount === 0) return;

        e.preventDefault();
        e.stopImmediatePropagation();

        try {
            const dt = new DataTransfer();
            dt.setData('text/plain', normalized);

            const syntheticEvent = new ClipboardEvent('paste', {
                bubbles: true,
                cancelable: true,
                composed: true,
                clipboardData: dt
            });

            isSyntheticPaste = true;
            e.target.dispatchEvent(syntheticEvent);
            showToast(T.pasted(convertedCount), 'done', 2200);
        } catch (err) {
            console.error(T.logPrefix, err);
            // Fallback to plain insertText if ClipboardEvent construction is restricted
            document.execCommand('insertText', false, normalized);
            showToast(T.pasted(convertedCount), 'done', 2200);
        } finally {
            isSyntheticPaste = false;
        }
    }, true);

    // -------------------------------------------------------------------------
    // Core 2: Existing Block Conversion via Ctrl+Shift+E (Fallback & Repair)
    // -------------------------------------------------------------------------

    function isInlineCode(node, stopAt) {
        let cur = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        while (cur && cur !== stopAt) {
            if (cur.tagName === 'CODE') return true;
            if (cur.tagName === 'SPAN' && cur.style && /mono|courier/i.test(cur.style.fontFamily)) {
                return true;
            }
            cur = cur.parentElement;
        }
        return false;
    }

    function isInvalidContext(node) {
        const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        if (!el) return true;

        if (
            el.closest('.notion-code-block') ||
            el.closest('.notion-equation-block') ||
            el.closest('[data-content-editable-void="true"]') ||
            el.closest('.notion-overlay-container') ||
            el.closest('.notion-topbar') ||
            el.closest('.notion-sidebar-container')
        ) {
            return true;
        }

        const pageContent = document.querySelector('.notion-page-content');
        if (pageContent && !pageContent.contains(el)) {
            return true;
        }

        return false;
    }

    function getEditorTextMap(editorEl) {
        const walker = document.createTreeWalker(editorEl, NodeFilter.SHOW_TEXT, {
            acceptNode: n => (isInvalidContext(n) || isInlineCode(n, editorEl))
                ? NodeFilter.FILTER_REJECT
                : NodeFilter.FILTER_ACCEPT
        });

        const segments = [];
        let fullText = '';
        let node;
        while ((node = walker.nextNode())) {
            const len = node.textContent.length;
            if (len === 0) continue;
            segments.push({ node, start: fullText.length, end: fullText.length + len });
            fullText += node.textContent;
        }
        return { fullText, segments };
    }

    function createRangeFromOffsets(segments, startOffset, endOffset) {
        let startNode = null, startLocal = 0;
        let endNode = null, endLocal = 0;

        for (const seg of segments) {
            if (!startNode && startOffset >= seg.start && startOffset < seg.end) {
                startNode = seg.node;
                startLocal = startOffset - seg.start;
            }
            if (endOffset > seg.start && endOffset <= seg.end) {
                endNode = seg.node;
                endLocal = endOffset - seg.start;
                break;
            }
        }

        if (!startNode || !endNode) return null;
        const range = document.createRange();
        range.setStart(startNode, startLocal);
        range.setEnd(endNode, endLocal);
        return range;
    }

    function getSelectionOffsetsInEditor(selectionRange, segments) {
        let minStart = Infinity;
        let maxEnd = -1;

        for (const seg of segments) {
            if (!selectionRange.intersectsNode(seg.node)) continue;

            const segRange = document.createRange();
            segRange.selectNodeContents(seg.node);

            const localStart = selectionRange.compareBoundaryPoints(Range.START_TO_START, segRange) > 0
                ? (selectionRange.startContainer === seg.node ? selectionRange.startOffset : 0)
                : 0;
            const localEnd = selectionRange.compareBoundaryPoints(Range.END_TO_END, segRange) < 0
                ? (selectionRange.endContainer === seg.node ? selectionRange.endOffset : seg.end - seg.start)
                : seg.end - seg.start;

            if (localEnd > localStart) {
                minStart = Math.min(minStart, seg.start + localStart);
                maxEnd = Math.max(maxEnd, seg.start + localEnd);
            }
        }

        if (minStart === Infinity || maxEnd <= minStart) return null;
        return { start: minStart, end: maxEnd };
    }

    async function simulateClick(element) {
        const rect = element.getBoundingClientRect();
        const clientX = rect.left + rect.width / 2;
        const clientY = rect.top + rect.height / 2;
        const opts = { bubbles: true, cancelable: true, clientX, clientY };

        element.dispatchEvent(new MouseEvent('mousemove', opts));
        element.dispatchEvent(new MouseEvent('mouseenter', opts));
        element.dispatchEvent(new MouseEvent('mousedown', opts));
        await sleep(15);
        element.dispatchEvent(new MouseEvent('mouseup', opts));
        element.dispatchEvent(new MouseEvent('click', opts));
    }

    function dispatchKey(target, key, code, keyCode, extra = {}) {
        const init = {
            key,
            code,
            keyCode,
            which: keyCode,
            bubbles: true,
            cancelable: true,
            composed: true,
            ...extra
        };
        target.dispatchEvent(new KeyboardEvent('keydown', init));
        target.dispatchEvent(new KeyboardEvent('keyup', init));
    }

    function selectEditorContents(editorEl) {
        editorEl.focus();
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(editorEl);
        selection.removeAllRanges();
        selection.addRange(range);
    }

    function fireInlineEquationShortcut(targetEl) {
        const target = targetEl || document.activeElement || document.body;
        dispatchKey(target, 'E', 'KeyE', 69, {
            ctrlKey: !IS_MAC,
            metaKey: IS_MAC,
            shiftKey: true
        });
    }

    const CONFIRM_LABELS = ['完成', '保存', 'Done', 'Save'];
    const BLOCK_EQUATION_MENU_REGEX = /block equation|块级公式|公式块/i;

    function findFormulaOverlayInput() {
        const overlay = document.querySelector('.notion-overlay-container');
        if (!overlay) return null;
        const candidates = overlay.querySelectorAll('textarea, input[type="text"], [contenteditable="true"]');
        for (const el of candidates) {
            const rect = el.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) return el;
        }
        return null;
    }

    function findConfirmButton() {
        const overlay = document.querySelector('.notion-overlay-container');
        if (!overlay) return null;
        const buttons = Array.from(overlay.querySelectorAll('[role="button"], button'));
        return buttons.find(btn => CONFIRM_LABELS.includes(btn.textContent.trim())) || null;
    }

    function setOverlayInputValue(input, latexContent) {
        input.focus();
        if (input.tagName === 'TEXTAREA' || input.tagName === 'INPUT') {
            input.select();
            document.execCommand('insertText', false, latexContent);
            if (input.value !== latexContent) {
                const proto = input.tagName === 'TEXTAREA'
                    ? HTMLTextAreaElement.prototype
                    : HTMLInputElement.prototype;
                const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
                if (setter) {
                    setter.call(input, latexContent);
                    input.dispatchEvent(new InputEvent('input', {
                        bubbles: true,
                        inputType: 'insertText',
                        data: latexContent
                    }));
                }
            }
        } else {
            const sel = window.getSelection();
            const range = document.createRange();
            range.selectNodeContents(input);
            sel.removeAllRanges();
            sel.addRange(range);
            document.execCommand('insertText', false, latexContent);
        }
    }

    async function confirmFormulaDialog() {
        const btn = await waitFor(findConfirmButton, 1200, 35);
        if (btn) {
            await simulateClick(btn);
        } else {
            const openInput = findFormulaOverlayInput();
            if (openInput) {
                dispatchKey(openInput, 'Enter', 'Enter', 13);
            }
        }
        await waitFor(() => !findFormulaOverlayInput(), 1200, 30);
        await sleep(40);
        return Boolean(btn);
    }

    async function fillEquationOverlay(latexContent, timeoutMs = 1200) {
        const input = await waitFor(findFormulaOverlayInput, timeoutMs, 35);
        if (!input) return false;

        await sleep(25);
        setOverlayInputValue(input, latexContent);
        await sleep(40);
        await confirmFormulaDialog();
        return true;
    }

    async function convertToBlockEquation(editorEl, latexContent) {
        selectEditorContents(editorEl);
        await sleep(25);

        document.execCommand('insertText', false, '/math');

        const menuItem = await waitFor(() => {
            const overlay = document.querySelector('.notion-overlay-container');
            if (!overlay) return null;
            const items = Array.from(overlay.querySelectorAll('[role="menuitem"], [role="option"], [role="button"]'));
            return items.find(el => BLOCK_EQUATION_MENU_REGEX.test(el.textContent.trim())) || null;
        }, 800, 30);

        if (menuItem) {
            await simulateClick(menuItem);
        } else {
            dispatchKey(document.activeElement || editorEl, 'Enter', 'Enter', 13);
        }

        const filled = await fillEquationOverlay(latexContent, 1200);
        if (filled) return true;

        if (!shouldAbort) {
            dispatchKey(document.activeElement || document.body, 'Escape', 'Escape', 27);
            await sleep(40);
            if (document.contains(editorEl)) {
                selectEditorContents(editorEl);
                await sleep(25);
                document.execCommand('delete', false, null);
                await sleep(40);
                fireInlineEquationShortcut(editorEl);
                const fallbackOk = await fillEquationOverlay(latexContent, 900);
                if (!fallbackOk) {
                    document.execCommand('insertText', false, `$$${latexContent}$$`);
                    return false;
                }
                return true;
            }
        }
        return false;
    }

    async function removeTrailingBlocks(editors) {
        for (const el of [...editors].reverse()) {
            if (shouldAbort || !document.contains(el)) continue;
            selectEditorContents(el);
            await sleep(20);
            document.execCommand('delete', false, null);
            await sleep(20);
            if (document.contains(el) && el.textContent.trim() === '') {
                el.focus();
                dispatchKey(el, 'Backspace', 'Backspace', 8);
                await sleep(30);
            }
        }
    }

    async function convertToInlineEquation(editorEl, item) {
        if (findFormulaOverlayInput()) {
            await confirmFormulaDialog();
        }

        editorEl.focus();
        await sleep(25);

        const { segments } = getEditorTextMap(editorEl);
        const range = createRangeFromOffsets(segments, item.index, item.endIndex);
        if (!range) return false;

        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        await sleep(25);

        document.execCommand('delete', false, null);
        await sleep(45);

        fireInlineEquationShortcut(editorEl);
        let input = await waitFor(findFormulaOverlayInput, 500, 30);

        if (!input && !shouldAbort) {
            editorEl.focus();
            await sleep(30);
            fireInlineEquationShortcut(editorEl);
            input = await waitFor(findFormulaOverlayInput, 600, 30);
        }

        if (!input) {
            if (!shouldAbort && document.contains(editorEl)) {
                editorEl.focus();
                document.execCommand('insertText', false, item.fullMatch);
                await sleep(30);
            }
            return false;
        }

        await sleep(20);
        setOverlayInputValue(input, item.inner);
        await sleep(35);
        await confirmFormulaDialog();
        return true;
    }

    async function processTask(task) {
        if (task.type === 'multiline-block') {
            const ok = await convertToBlockEquation(task.editors[0], task.latex);
            if (ok && !shouldAbort) {
                await removeTrailingBlocks(task.editors.slice(1));
                return { ok: 1, fail: 0 };
            }
            return { ok: 0, fail: 1 };
        }

        const { editor, formulas, isFullBlockEligible } = task;
        const { fullText } = getEditorTextMap(editor);
        if (
            isFullBlockEligible &&
            formulas.length === 1 &&
            formulas[0].isBlock &&
            fullText.trim() === formulas[0].fullMatch.trim()
        ) {
            const ok = await convertToBlockEquation(editor, formulas[0].inner);
            return ok ? { ok: 1, fail: 0 } : { ok: 0, fail: 1 };
        }

        let okCount = 0;
        let failCount = 0;
        const reversed = [...formulas].reverse();
        for (const item of reversed) {
            if (shouldAbort) break;
            const ok = await convertToInlineEquation(editor, item);
            if (ok) okCount++;
            else failCount++;
        }
        return { ok: okCount, fail: failCount };
    }

    function buildTasksFromEditors(editors, selectionRange = null) {
        const tasks = [];
        let i = 0;

        while (i < editors.length) {
            const editor = editors[i];
            const { fullText, segments } = getEditorTextMap(editor);
            const trimmed = fullText.trim();

            const openDelim = trimmed === '$$' ? '$$' : trimmed === '\\[' ? '\\]' : null;
            if (openDelim) {
                let closeIdx = -1;
                const innerLines = [];
                for (let j = i + 1; j < editors.length; j++) {
                    const nextText = getEditorTextMap(editors[j]).fullText;
                    if (nextText.trim() === openDelim) {
                        closeIdx = j;
                        break;
                    }
                    innerLines.push(nextText);
                }
                const mergedLatex = innerLines.join('\n').trim();
                if (closeIdx !== -1 && mergedLatex) {
                    tasks.push({
                        type: 'multiline-block',
                        editors: editors.slice(i, closeIdx + 1),
                        latex: mergedLatex,
                        count: 1
                    });
                    i = closeIdx + 1;
                    continue;
                }
            }

            let formulas = parseFormulas(fullText);
            let isFullBlockEligible = true;

            if (selectionRange && formulas.length > 0) {
                const bounds = getSelectionOffsetsInEditor(selectionRange, segments);
                if (!bounds) {
                    formulas = [];
                } else {
                    formulas = formulas.filter(
                        f => f.index >= bounds.start && f.endIndex <= bounds.end
                    );
                    const selectedTrimmed = fullText.slice(bounds.start, bounds.end).trim();
                    isFullBlockEligible = selectedTrimmed === fullText.trim();
                }
            }

            if (formulas.length > 0) {
                tasks.push({
                    type: 'single-block',
                    editor,
                    formulas,
                    isFullBlockEligible,
                    count: formulas.length
                });
            }
            i++;
        }

        return tasks;
    }

    function getEditableBlocks() {
        const root = document.querySelector('.notion-page-content') || document;
        return Array.from(root.querySelectorAll('[contenteditable="true"]'))
            .filter(el => !isInvalidContext(el));
    }

    function collectTasks() {
        const selection = window.getSelection();

        if (selection && selection.rangeCount > 0 && !selection.isCollapsed) {
            const range = selection.getRangeAt(0);
            const intersectingEditors = getEditableBlocks().filter(el => range.intersectsNode(el));
            const tasks = buildTasksFromEditors(intersectingEditors, range);
            if (tasks.length === 0) {
                return null;
            }
            return { mode: 'selection', tasks };
        }

        if (selection && selection.anchorNode) {
            const anchorEl = selection.anchorNode.nodeType === Node.ELEMENT_NODE
                ? selection.anchorNode
                : selection.anchorNode.parentElement;
            const currentEditor = anchorEl?.closest('[contenteditable="true"]');

            if (currentEditor && !isInvalidContext(currentEditor)) {
                const tasks = buildTasksFromEditors([currentEditor]);
                if (tasks.length > 0) {
                    return { mode: 'line', tasks };
                }
            }
        }

        const tasks = buildTasksFromEditors(getEditableBlocks());
        return { mode: 'document', tasks };
    }

    async function runConversion(taskBundle) {
        if (isProcessing) return;
        isProcessing = true;
        shouldAbort = false;

        try {
            const { mode, tasks } = taskBundle;
            const modeLabel = T.mode[mode] || T.mode.document;
            const totalFormulas = tasks.reduce((sum, t) => sum + t.count, 0);

            if (totalFormulas === 0) {
                showToast(T.noFormula, 'warn', 1800);
                return;
            }

            let converted = 0;
            let failed = 0;
            showToast(T.progress(modeLabel, 0, totalFormulas), 'processing');

            for (const task of [...tasks].reverse()) {
                if (shouldAbort) break;
                const { ok, fail } = await processTask(task);
                converted += ok;
                failed += fail;
                if (!shouldAbort) {
                    showToast(T.progress(modeLabel, converted + failed, totalFormulas), 'processing');
                }
            }

            if (shouldAbort) {
                showToast(T.aborted(converted), 'warn', 2200);
            } else {
                showToast(T.finished(converted, failed), failed > 0 ? 'warn' : 'done', 2400);
            }
        } catch (err) {
            console.error(T.logPrefix, err);
            showToast(T.failed(err.message), 'warn', 3000);
        } finally {
            isProcessing = false;
            shouldAbort = false;
        }
    }

    document.addEventListener('keydown', function (e) {
        if (!e.isTrusted) return;

        if (isProcessing && e.key === 'Escape') {
            shouldAbort = true;
            return;
        }

        const modKey = IS_MAC ? e.metaKey : e.ctrlKey;
        if (modKey && e.shiftKey && e.key.toLowerCase() === 'e') {
            const taskBundle = collectTasks();
            if (taskBundle === null) return;

            e.preventDefault();
            e.stopPropagation();
            runConversion(taskBundle);
        }
    }, true);

})();
