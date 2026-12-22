<!-- vicem-i18n: lang=pt-BR source=README.md version=1.5.0 -->
# Vicem
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-rakkunn-vicem-2aa76e9f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-rakkunn-vicem-2aa76e9f)


Ferramenta sem dependências e sem chamadas de rede para compressão de contexto e handoff entre agentes de IA (CLI · servidor MCP · GUI local).  
Reduz de 85.6% a 92.4% dos tokens líquidos efetivos e transfere `.vicem/BATON.md` entre Claude Code, Codex, Cursor, Windsurf, Gemini CLI e Antigravity IDE.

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
  <strong>Português</strong> ·
  <a href="./README.ru.md">Русский</a> ·
  <a href="./README.hi.md">हिन्दी</a>
</p>
<!-- vicem-i18n-switcher:end -->

## Início rápido

```bash
# Abrir a GUI local de handoff
npx -y vicem-cli gui

# Compactar a sessão atual e transferir para o agente de destino
npx -y vicem-cli codex
npx -y vicem-cli claude
npx -y vicem-cli cursor

# Registrar o servidor MCP
claude mcp add vicem -- npx -y vicem-cli mcp
codex mcp add vicem -- npx -y vicem-cli mcp
```

## Comandos principais

```bash
vicem self        # Compactar a sessão atual no local
vicem back        # Retornar ao agente anterior e remover regras temporárias
vicem xray        # Diagnóstico de prontidão de IA, desperdício de tokens e segurança
vicem map         # Gerar mapa estrutural reversível do repositório
vicem stats       # Ver taxa de acerto de cache (CHR) e economia líquida (NTR)
vicem doctor      # Diagnosticar agentes locais e ambiente
```

## Como funciona

- **Esqueletização AST reversível**: mantém assinaturas e tags `[pure]` / `[effects: ...]` / `[unknown]`, grava os corpos em `.vicem/ledger.json` e restaura sob demanda via `vicem_rehydrate(file, symbol)`.
- **Mascaramento em tempo real**: o hook `PostToolUse` (`vicem init --agent-hooks`) arquiva saídas longas de `Bash`/`Read` em `.vicem/raw/` e retorna apenas o essencial.
- **Segurança local**: redação de segredos, defesa contra injeção indireta de prompt e zero chamadas de rede.

## Verificação e documentação

```bash
shasum -a 256 -c SHA256SUMS
node --test test/*.test.mjs
```

- Documentação completa em inglês: [README.md](../../README.md)
- Benchmark: [docs/BENCHMARK.md](../../docs/BENCHMARK.md) · Compatibilidade: [docs/COMPATIBILITY.md](../../docs/COMPATIBILITY.md) · Segurança: [SECURITY.md](../../SECURITY.md)
