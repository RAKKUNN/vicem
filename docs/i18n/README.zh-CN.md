<!-- vicem-i18n: lang=zh-CN source=README.md version=1.5.0 -->
# Vicem
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-rakkunn-vicem-2aa76e9f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-rakkunn-vicem-2aa76e9f)


零依赖、零网络调用的 AI 编程代理上下文压缩与会话交接工具（CLI · MCP 服务器 · 本地 GUI）。  
可将当前会话的净有效 Token 减少 85.6–92.4%，并通过 `.vicem/BATON.md` 在 Claude Code、Codex、Cursor、Windsurf、Gemini CLI 和 Antigravity IDE 之间接续任务。

<!-- vicem-i18n-switcher:start -->
<p align="left">
  <a href="../../README.md">English</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.ja.md">日本語</a> ·
  <strong>简体中文</strong> ·
  <a href="./README.zh-TW.md">繁體中文</a> ·
  <a href="./README.es.md">Español</a> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./README.de.md">Deutsch</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a> ·
  <a href="./README.hi.md">हिन्दी</a>
</p>
<!-- vicem-i18n-switcher:end -->

## 快速开始

```bash
# 启动本地交接 GUI
npx -y vicem-cli gui

# 压缩当前会话并交接至目标代理
npx -y vicem-cli codex
npx -y vicem-cli claude
npx -y vicem-cli cursor

# 注册 MCP 服务器
claude mcp add vicem -- npx -y vicem-cli mcp
codex mcp add vicem -- npx -y vicem-cli mcp
```

## 常用命令

```bash
vicem self        # 就地压缩当前会话上下文
vicem back        # 返回上一个代理并卸载临时规则
vicem xray        # 检查 AI 就绪度、Token 浪费与安全风险
vicem map         # 生成可逆的仓库结构索引
vicem stats       # 查看缓存命中率 (CHR) 与净节省率 (NTR)
vicem doctor      # 诊断本地代理与运行环境
```

## 工作原理

- **可逆 AST 骨架化**：保留签名与 `[pure]` / `[effects: ...]` / `[unknown]` 标签，函数体存入 `.vicem/ledger.json`，按需通过 `vicem_rehydrate(file, symbol)` 还原。
- **实时输出屏蔽**：通过 `PostToolUse` 钩子（`vicem init --agent-hooks`）将冗长的 `Bash`/`Read` 输出归档至 `.vicem/raw/` 并返回精简内容。
- **本地安全防护**：密钥自动脱敏、间接提示词注入防御、零外部网络请求。

## 验证与文档

```bash
shasum -a 256 -c SHA256SUMS
node --test test/*.test.mjs
```

- 完整英文文档：[README.md](../../README.md)
- 基准测试：[docs/BENCHMARK.md](../../docs/BENCHMARK.md) · 兼容性：[docs/COMPATIBILITY.md](../../docs/COMPATIBILITY.md) · 安全说明：[SECURITY.md](../../SECURITY.md)
