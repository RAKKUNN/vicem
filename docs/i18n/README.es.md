<!-- vicem-i18n: lang=es source=README.md version=1.5.0 -->
# Vicem
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-rakkunn-vicem-2aa76e9f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-rakkunn-vicem-2aa76e9f)


Herramienta sin dependencias y sin llamadas de red para comprimir contexto y transferir sesiones entre agentes de IA (CLI · servidor MCP · GUI local).  
Reduce entre 85.6% y 92.4% los tokens netos efectivos y transfiere `.vicem/BATON.md` entre Claude Code, Codex, Cursor, Windsurf, Gemini CLI y Antigravity IDE.

<!-- vicem-i18n-switcher:start -->
<p align="left">
  <a href="../../README.md">English</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.ja.md">日本語</a> ·
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="./README.zh-TW.md">繁體中文</a> ·
  <strong>Español</strong> ·
  <a href="./README.fr.md">Français</a> ·
  <a href="./README.de.md">Deutsch</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a> ·
  <a href="./README.hi.md">हिन्दी</a>
</p>
<!-- vicem-i18n-switcher:end -->

## Inicio rápido

```bash
# Abrir la GUI local de transferencia
npx -y vicem-cli gui

# Comprimir la sesión actual y transferirla al agente destino
npx -y vicem-cli codex
npx -y vicem-cli claude
npx -y vicem-cli cursor

# Registrar el servidor MCP
claude mcp add vicem -- npx -y vicem-cli mcp
codex mcp add vicem -- npx -y vicem-cli mcp
```

## Comandos principales

```bash
vicem self        # Comprimir la sesión actual en el sitio
vicem back        # Volver al agente anterior y desmontar reglas temporales
vicem xray        # Diagnóstico de preparación IA, desperdicio de tokens y seguridad
vicem map         # Generar mapa estructural reversible del repositorio
vicem stats       # Ver tasa de acierto de caché (CHR) y ahorro neto (NTR)
vicem doctor      # Diagnosticar agentes locales y entorno
```

## Cómo funciona

- **Esqueletización AST reversible**: mantiene firmas y etiquetas `[pure]` / `[effects: ...]` / `[unknown]`, guarda los cuerpos en `.vicem/ledger.json` y los restaura bajo demanda con `vicem_rehydrate(file, symbol)`.
- **Enmascarado en tiempo real**: el hook `PostToolUse` (`vicem init --agent-hooks`) archiva salidas largas de `Bash`/`Read` en `.vicem/raw/` y devuelve un resumen limpio.
- **Seguridad local**: redacción de secretos, defensa contra inyección indirecta de prompts y cero llamadas de red.

## Verificación y documentación

```bash
shasum -a 256 -c SHA256SUMS
node --test test/*.test.mjs
```

- Documentación completa en inglés: [README.md](../../README.md)
- Benchmark: [docs/BENCHMARK.md](../../docs/BENCHMARK.md) · Compatibilidad: [docs/COMPATIBILITY.md](../../docs/COMPATIBILITY.md) · Seguridad: [SECURITY.md](../../SECURITY.md)
