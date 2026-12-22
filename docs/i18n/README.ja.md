<!-- vicem-i18n: lang=ja source=README.md version=1.5.0 -->
# Vicem
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-rakkunn-vicem-2aa76e9f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-rakkunn-vicem-2aa76e9f)


依存関係ゼロ・ネットワーク通信ゼロの AI エージェント向けコンテキスト圧縮・ハンドオフツール（CLI · MCP サーバー · ローカル GUI）。  
アクティブなセッションの正味有効トークンを 85.6–92.4% 削減し、`.vicem/BATON.md` を介して Claude Code、Codex、Cursor、Windsurf、Gemini CLI、Antigravity IDE 間で作業を引き継ぎます。

<!-- vicem-i18n-switcher:start -->
<p align="left">
  <a href="../../README.md">English</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <strong>日本語</strong> ·
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="./README.zh-TW.md">繁體中文</a> ·
  <a href="./README.es.md">Español</a> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./README.de.md">Deutsch</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a> ·
  <a href="./README.hi.md">हिन्दी</a>
</p>
<!-- vicem-i18n-switcher:end -->

## クイックスタート

```bash
# ローカルハンドオフ GUI を起動
npx -y vicem-cli gui

# 現在のセッションを圧縮してターゲットへ引き継ぎ
npx -y vicem-cli codex
npx -y vicem-cli claude
npx -y vicem-cli cursor

# MCP サーバーを登録
claude mcp add vicem -- npx -y vicem-cli mcp
codex mcp add vicem -- npx -y vicem-cli mcp
```

## 主なコマンド

```bash
vicem self        # 現在のセッションをその場で圧縮
vicem back        # 前のエージェントへ戻し一時ルールを解除
vicem xray        # AI 対応度・トークン浪費・セキュリティ診断
vicem map         # 可逆リポジトリ構造マップを生成
vicem stats       # キャッシュヒット率(CHR)・正味削減率(NTR)を表示
vicem doctor      # ローカルエージェントと環境を診断
```

## 仕組み

- **可逆 AST スケルトン化**: シグネチャと `[pure]` / `[effects: ...]` / `[unknown]` タグを残し、本体は `.vicem/ledger.json` に保存します。必要時に `vicem_rehydrate(file, symbol)` で復元します。
- **リアルタイム出力マスク**: `PostToolUse` フック（`vicem init --agent-hooks`）で冗長な `Bash`/`Read` 出力を `.vicem/raw/` に退避し要点のみ返します。
- **ローカル防御**: 秘匿情報の自動マスク、間接プロンプトインジェクション防御、外部通信ゼロ。

## 検証とドキュメント

```bash
shasum -a 256 -c SHA256SUMS
node --test test/*.test.mjs
```

- 英語ドキュメント全文: [README.md](../../README.md)
- ベンチマーク: [docs/BENCHMARK.md](../../docs/BENCHMARK.md) · 互換性: [docs/COMPATIBILITY.md](../../docs/COMPATIBILITY.md) · セキュリティ: [SECURITY.md](../../SECURITY.md)
