<!-- vicem-i18n: lang=hi source=README.md version=1.5.0 -->
# Vicem
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-rakkunn-vicem-2aa76e9f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-rakkunn-vicem-2aa76e9f)


शून्य निर्भरता और शून्य नेटवर्क कॉल वाला AI एजेंट कॉन्टेक्स्ट संपीड़न और सत्र हैंडऑफ़ टूल (CLI · MCP सर्वर · लोकल GUI)।  
यह सक्रिय कोडिंग सत्र के शुद्ध प्रभावी टोकन 85.6–92.4% कम करता है और `.vicem/BATON.md` के माध्यम से Claude Code, Codex, Cursor, Windsurf, Gemini CLI व Antigravity IDE के बीच कार्य आगे बढ़ाता है।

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
  <a href="./README.ru.md">Русский</a> ·
  <strong>हिन्दी</strong>
</p>
<!-- vicem-i18n-switcher:end -->

## त्वरित शुरुआत

```bash
# लोकल हैंडऑफ़ GUI चलाएँ
npx -y vicem-cli gui

# वर्तमान सत्र संपीड़ित कर लक्ष्य एजेंट को सौंपें
npx -y vicem-cli codex
npx -y vicem-cli claude
npx -y vicem-cli cursor

# MCP सर्वर जोड़ें
claude mcp add vicem -- npx -y vicem-cli mcp
codex mcp add vicem -- npx -y vicem-cli mcp
```

## मुख्य कमांड

```bash
vicem self        # वर्तमान सत्र का कॉन्टेक्स्ट वहीं संपीड़ित करें
vicem back        # पिछले एजेंट पर लौटें और अस्थायी नियम हटाएँ
vicem xray        # AI तैयारी, टोकन बर्बादी और सुरक्षा जाँच
vicem map         # प्रतिवर्ती रिपॉजिटरी संरचना मानचित्र बनाएँ
vicem stats       # कैश हिट दर (CHR) और शुद्ध बचत (NTR) देखें
vicem doctor      # लोकल एजेंट और पर्यावरण की जाँच करें
```

## यह कैसे काम करता है

- **प्रतिवर्ती AST स्केलेटनीकरण**: सिग्नेचर और `[pure]` / `[effects: ...]` / `[unknown]` टैग रखता है, फ़ंक्शन बॉडी `.vicem/ledger.json` में सहेजता है और आवश्यकता पर `vicem_rehydrate(file, symbol)` से पुनर्स्थापित करता है।
- **रियल-टाइम आउटपुट मास्किंग**: `PostToolUse` हुक (`vicem init --agent-hooks`) लंबे `Bash`/`Read` आउटपुट को `.vicem/raw/` में सहेजकर केवल सार लौटाता है।
- **लोकल सुरक्षा**: सीक्रेट मास्किंग, अप्रत्यक्ष प्रॉम्प्ट इंजेक्शन से बचाव, और शून्य नेटवर्क कॉल।

## सत्यापन और दस्तावेज़

```bash
shasum -a 256 -c SHA256SUMS
node --test test/*.test.mjs
```

- पूर्ण अंग्रेज़ी दस्तावेज़: [README.md](../../README.md)
- बेंचमार्क: [docs/BENCHMARK.md](../../docs/BENCHMARK.md) · संगतता: [docs/COMPATIBILITY.md](../../docs/COMPATIBILITY.md) · सुरक्षा: [SECURITY.md](../../SECURITY.md)
