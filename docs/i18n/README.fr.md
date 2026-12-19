<!-- vicem-i18n: lang=fr source=README.md version=1.5.0 -->
# Vicem
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-rakkunn-vicem-2aa76e9f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-rakkunn-vicem-2aa76e9f)


Outil sans dépendance et sans appel réseau pour compresser le contexte et transférer une session entre agents IA (CLI · serveur MCP · GUI locale).  
Réduit de 85.6–92.4% les tokens nets effectifs et transfère `.vicem/BATON.md` entre Claude Code, Codex, Cursor, Windsurf, Gemini CLI et Antigravity IDE.

<!-- vicem-i18n-switcher:start -->
<p align="left">
  <a href="../../README.md">English</a> ·
  <a href="./README.ko.md">한국어</a> ·
  <a href="./README.ja.md">日本語</a> ·
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="./README.zh-TW.md">繁體中文</a> ·
  <a href="./README.es.md">Español</a> ·
  <strong>Français</strong> ·
  <a href="./README.de.md">Deutsch</a> ·
  <a href="./README.pt-BR.md">Português</a> ·
  <a href="./README.ru.md">Русский</a> ·
  <a href="./README.hi.md">हिन्दी</a>
</p>
<!-- vicem-i18n-switcher:end -->

## Démarrage rapide

```bash
# Lancer la GUI locale de transfert
npx -y vicem-cli gui

# Compresser la session courante et transférer vers l'agent cible
npx -y vicem-cli codex
npx -y vicem-cli claude
npx -y vicem-cli cursor

# Enregistrer le serveur MCP
claude mcp add vicem -- npx -y vicem-cli mcp
codex mcp add vicem -- npx -y vicem-cli mcp
```

## Commandes principales

```bash
vicem self        # Compresser la session en cours sur place
vicem back        # Revenir à l'agent précédent et démonter les règles temporaires
vicem xray        # Diagnostic de préparation IA, gaspillage de tokens et sécurité
vicem map         # Générer une carte structurelle réversible du dépôt
vicem stats       # Afficher le taux de succès cache (CHR) et l'économie nette (NTR)
vicem doctor      # Diagnostiquer les agents locaux et l'environnement
```

## Fonctionnement

- **Squelettisation AST réversible** : conserve les signatures et balises `[pure]` / `[effects: ...]` / `[unknown]`, stocke les corps dans `.vicem/ledger.json` et les restaure à la demande via `vicem_rehydrate(file, symbol)`.
- **Masquage en temps réel** : le hook `PostToolUse` (`vicem init --agent-hooks`) archive les sorties longues `Bash`/`Read` dans `.vicem/raw/` et renvoie l'essentiel.
- **Sécurité locale** : masquage des secrets, protection contre l'injection indirecte de prompt et zéro appel réseau.

## Vérification et documentation

```bash
shasum -a 256 -c SHA256SUMS
node --test test/*.test.mjs
```

- Documentation complète en anglais : [README.md](../../README.md)
- Benchmark : [docs/BENCHMARK.md](../../docs/BENCHMARK.md) · Compatibilité : [docs/COMPATIBILITY.md](../../docs/COMPATIBILITY.md) · Sécurité : [SECURITY.md](../../SECURITY.md)
