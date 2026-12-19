<!-- vicem-i18n: lang=ru source=README.md version=1.5.0 -->
# Vicem
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-rakkunn-vicem-2aa76e9f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-rakkunn-vicem-2aa76e9f)


Инструмент без зависимостей и сетевых вызовов для сжатия контекста и передачи сессий между ИИ-агентами (CLI · MCP-сервер · локальный GUI).  
Сокращает чистые эффективные токены на 85.6–92.4% и передаёт `.vicem/BATON.md` между Claude Code, Codex, Cursor, Windsurf, Gemini CLI и Antigravity IDE.

<!-- vicem-i18n-switcher:start -->
<p align="left">
  <a href="../../README.md">English</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.ja.md">日本語</a> ·
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="./README.zh-TW.md">繁體中文</a> ·
  <a href="./README.es.md">Español</a> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./README.de.md">Deutsch</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <strong>Русский</strong> ·
  <a href="./README.hi.md">हिन्दी</a>
</p>
<!-- vicem-i18n-switcher:end -->

## Быстрый старт

```bash
# Запустить локальный GUI передачи контекста
npx -y vicem-cli gui

# Сжать текущую сессию и передать целевому агенту
npx -y vicem-cli codex
npx -y vicem-cli claude
npx -y vicem-cli cursor

# Подключить MCP-сервер
claude mcp add vicem -- npx -y vicem-cli mcp
codex mcp add vicem -- npx -y vicem-cli mcp
```

## Основные команды

```bash
vicem self        # Сжать текущую сессию на месте
vicem back        # Вернуться к предыдущему агенту и убрать временные правила
vicem xray        # Проверка готовности к ИИ, потерь токенов и безопасности
vicem map         # Построить обратимую структурную карту репозитория
vicem stats       # Показать cache hit rate (CHR) и чистую экономию (NTR)
vicem doctor      # Диагностика локальных агентов и окружения
```

## Принцип работы

- **Обратимая AST-скелетонизация**: сохраняет сигнатуры и теги `[pure]` / `[effects: ...]` / `[unknown]`, хранит тела функций в `.vicem/ledger.json` и восстанавливает их по запросу через `vicem_rehydrate(file, symbol)`.
- **Маскирование в реальном времени**: хук `PostToolUse` (`vicem init --agent-hooks`) сохраняет длинные выводы `Bash`/`Read` в `.vicem/raw/` и возвращает только суть.
- **Локальная защита**: маскирование секретов, защита от косвенных prompt-инъекций, ноль сетевых запросов.

## Проверка и документация

```bash
shasum -a 256 -c SHA256SUMS
node --test test/*.test.mjs
```

- Полная документация на английском: [README.md](../../README.md)
- Бенчмарк: [docs/BENCHMARK.md](../../docs/BENCHMARK.md) · Совместимость: [docs/COMPATIBILITY.md](../../docs/COMPATIBILITY.md) · Безопасность: [SECURITY.md](../../SECURITY.md)
