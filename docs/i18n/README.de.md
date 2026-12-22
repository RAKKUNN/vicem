<!-- vicem-i18n: lang=de source=README.md version=1.5.0 -->
# Vicem
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-rakkunn-vicem-2aa76e9f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-rakkunn-vicem-2aa76e9f)


Abhängigkeitsfreies Offline-Werkzeug für Kontextkomprimierung und Session-Übergaben zwischen KI-Coding-Agenten (CLI · MCP-Server · lokale GUI).  
Reduziert effektive Netto-Tokens um 85.6–92.4% und übergibt `.vicem/BATON.md` zwischen Claude Code, Codex, Cursor, Windsurf, Gemini CLI und Antigravity IDE.

<!-- vicem-i18n-switcher:start -->
<p align="left">
  <a href="../../README.md">English</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.ja.md">日本語</a> ·
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="./README.zh-TW.md">繁體中文</a> ·
  <a href="./README.es.md">Español</a> ·
  <a href="./README.fr.md">Français</a> ·
  <strong>Deutsch</strong> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a> ·
  <a href="./README.hi.md">हिन्दी</a>
</p>
<!-- vicem-i18n-switcher:end -->

## Schnellstart

```bash
# Lokale Handoff-GUI starten
npx -y vicem-cli gui

# Aktuelle Session komprimieren und an Zielagenten übergeben
npx -y vicem-cli codex
npx -y vicem-cli claude
npx -y vicem-cli cursor

# MCP-Server registrieren
claude mcp add vicem -- npx -y vicem-cli mcp
codex mcp add vicem -- npx -y vicem-cli mcp
```

## Wichtige Befehle

```bash
vicem self        # Laufende Session direkt komprimieren
vicem back        # Zum vorherigen Agenten zurückkehren und temporäre Regeln entfernen
vicem xray        # KI-Readiness-, Token- und Sicherheits-Check
vicem map         # Reversibles Strukturverzeichnis des Repositories erzeugen
vicem stats       # Cache-Trefferrate (CHR) und Netto-Ersparnis (NTR) anzeigen
vicem doctor      # Lokale Agenten und Umgebung prüfen
```

## Funktionsweise

- **Reversible AST-Skelettierung**: behält Signaturen und `[pure]` / `[effects: ...]` / `[unknown]`-Tags bei, speichert Funktionsrümpfe in `.vicem/ledger.json` und stellt sie bei Bedarf via `vicem_rehydrate(file, symbol)` wieder her.
- **Echtzeit-Maskierung**: der `PostToolUse`-Hook (`vicem init --agent-hooks`) archiviert lange `Bash`/`Read`-Ausgaben in `.vicem/raw/` und gibt nur die Kerninformationen zurück.
- **Lokaler Schutz**: automatische Secret-Schwärzung, Schutz vor indirekter Prompt-Injection, null Netzwerkaufrufe.

## Verifizierung & Dokumentation

```bash
shasum -a 256 -c SHA256SUMS
node --test test/*.test.mjs
```

- Vollständige englische Dokumentation: [README.md](../../README.md)
- Benchmark: [docs/BENCHMARK.md](../../docs/BENCHMARK.md) · Kompatibilität: [docs/COMPATIBILITY.md](../../docs/COMPATIBILITY.md) · Sicherheit: [SECURITY.md](../../SECURITY.md)
