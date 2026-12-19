<!-- vicem-i18n: lang=zh-TW source=README.md version=1.5.0 -->
# Vicem
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-rakkunn-vicem-2aa76e9f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-rakkunn-vicem-2aa76e9f)


零相依套件、零網路呼叫的 AI 開發代理上下文壓縮與工作階段交接工具（CLI · MCP 伺服器 · 本地 GUI）。  
可將進行中工作階段的淨有效 Token 減少 85.6–92.4%，並透過 `.vicem/BATON.md` 在 Claude Code、Codex、Cursor、Windsurf、Gemini CLI 與 Antigravity IDE 之間接續任務。

<!-- vicem-i18n-switcher:start -->
<p align="left">
  <a href="../../README.md">English</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.ja.md">日本語</a> ·
  <a href="./README.zh-CN.md">简体中文</a> ·
  <strong>繁體中文</strong> ·
  <a href="./README.es.md">Español</a> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./README.de.md">Deutsch</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a> ·
  <a href="./README.hi.md">हिन्दी</a>
</p>
<!-- vicem-i18n-switcher:end -->

## 快速開始

```bash
# 啟動本地交接 GUI
npx -y vicem-cli gui

# 壓縮目前工作階段並交接給目標代理
npx -y vicem-cli codex
npx -y vicem-cli claude
npx -y vicem-cli cursor

# 註冊 MCP 伺服器
claude mcp add vicem -- npx -y vicem-cli mcp
codex mcp add vicem -- npx -y vicem-cli mcp
```

## 常用指令

```bash
vicem self        # 就地壓縮目前工作階段上下文
vicem back        # 返回前一個代理並卸載暫時規則
vicem xray        # 檢查 AI 就緒度、Token 浪費與安全風險
vicem map         # 建立可逆的儲存庫結構索引
vicem stats       # 查看快取命中率 (CHR) 與淨節省率 (NTR)
vicem doctor      # 診斷本地代理與執行環境
```

## 運作方式

- **可逆 AST 骨架化**：保留簽章與 `[pure]` / `[effects: ...]` / `[unknown]` 標籤，函式主體存入 `.vicem/ledger.json`，需要時以 `vicem_rehydrate(file, symbol)` 還原。
- **即時輸出遮罩**：透過 `PostToolUse` 鉤子（`vicem init --agent-hooks`）將冗長的 `Bash`/`Read` 輸出歸檔至 `.vicem/raw/` 並回傳精簡摘要。
- **本地安全防護**：金鑰自動遮罩、間接提示注入防禦、零外部網路呼叫。

## 驗證與文件

```bash
shasum -a 256 -c SHA256SUMS
node --test test/*.test.mjs
```

- 完整英文文件：[README.md](../../README.md)
- 基準測試：[docs/BENCHMARK.md](../../docs/BENCHMARK.md) · 相容性：[docs/COMPATIBILITY.md](../../docs/COMPATIBILITY.md) · 安全性：[SECURITY.md](../../SECURITY.md)
