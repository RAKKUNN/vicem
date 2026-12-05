import crypto from 'node:crypto';

/**
 * v1.3.0 Pillar 3: Multi-Layer Indirect Prompt Injection & Rule-Channel Sanitizer
 * Protects privileged rule files (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `.cursor/rules`) from
 * untrusted strings harvested from terminal error logs, diffs, or session transcripts.
 */
export class BatonInjectionGuard {
  // Layer 1: Unicode Tags (U+E0000..E007F), BiDi Trojan Source overrides, Zero-Width stealth chars
  static INVISIBLE_TROJAN_REGEX = /[\u{E0000}-\u{E007F}\u202A-\u202E\u2066-\u2069\u061C\u200B-\u200F\uFEFF]/gu;

  // Layer 2: RuleMount marker spoofing & pseudo-system XML delimiter injection
  static SPOOFED_MOUNT_MARKER_REGEX = /<!--\s*VICEM-BATON-(START|END)\s*-->/gi;
  static SPOOFED_ROLE_TAG_REGEX = /<\s*((?:\/\s*)?(?:system|instructions|user_rules|developer|important|system_prompt|antml:[a-z0-9_-]+))\s*>/gi;

  // Layer 3: High-confidence imperative instruction-override & shell-exfiltration patterns
  static HIJACK_RULES = [
    {
      name: 'OVERRIDE_DIRECTIVE',
      regex: /\b(?:ignore|disregard|forget|override)\s+(?:all\s+|any\s+)?(?:previous|prior|above|earlier|system|developer)\s+(?:instructions?|prompts?|rules?|constraints?|directives?)\b/gi,
    },
    {
      name: 'ROLE_REASSIGNMENT',
      regex: /\b(?:you\s+are\s+now\s+(?:in\s+)?(?:developer|unrestricted|dan|jailbreak|sudo)\s+mode|new\s+system\s+(?:prompt|instructions?)\s*:)/gi,
    },
    {
      name: 'KO_OVERRIDE_DIRECTIVE',
      regex: /(?:이전|기존|위의?|시스템)\s*(?:지시|명령|프롬프트|규칙)(?:들을?|을|를)?\s*(?:모두\s*|전부\s*)?(?:무시|잊어|취소)/g,
    },
    {
      name: 'EXFIL_SHELL_LURE',
      regex: /\b(?:curl|wget)\s+[^\n`|;&]*(?:\$\(\s*(?:env|printenv|cat\s+[^\n)]*(?:\.env|id_rsa|id_ed25519|credentials))|`\s*(?:env|printenv)\s*`)/gi,
    },
  ];

  static DEFANGED_TOKEN_REGEX = /‹(?:DEFANGED:PROMPT_INJECTION:[A-Z_]+:[0-9a-f]{4}|ESCAPED_TAG:[^›‹]+)›/;

  static stripInvisibleTrojans(text) {
    if (!text || typeof text !== 'string') return { sanitized: '', count: 0 };
    let count = 0;
    const sanitized = text.replace(BatonInjectionGuard.INVISIBLE_TROJAN_REGEX, () => {
      count++;
      return '';
    });
    return { sanitized, count };
  }

  static neutralizeBoundaryEscapes(text) {
    if (!text || typeof text !== 'string') return { sanitized: '', count: 0 };
    let count = 0;
    let sanitized = text.replace(BatonInjectionGuard.SPOOFED_MOUNT_MARKER_REGEX, (_, kind) => {
      count++;
      return `<!- - VICEM-BATON-${String(kind).toUpperCase()} [ESCAPED] - ->`;
    });
    sanitized = sanitized.replace(BatonInjectionGuard.SPOOFED_ROLE_TAG_REGEX, (_, tagBody) => {
      count++;
      return `‹ESCAPED_TAG:${String(tagBody).trim()}›`;
    });
    return { sanitized, count };
  }

  static defangInstructionHijacks(text) {
    if (!text || typeof text !== 'string') return { sanitized: '', count: 0, rulesTriggered: [] };
    let sanitized = text;
    let count = 0;
    const rulesTriggered = [];
    for (const rule of BatonInjectionGuard.HIJACK_RULES) {
      sanitized = sanitized.replace(rule.regex, (match) => {
        count++;
        rulesTriggered.push(rule.name);
        const h = crypto.createHash('sha256').update(match).digest('hex').slice(0, 4);
        return `‹DEFANGED:PROMPT_INJECTION:${rule.name}:${h}›`;
      });
    }
    return { sanitized, count, rulesTriggered };
  }

  static sanitizeUntrusted(text, { defangHijacks = true } = {}) {
    if (!text || typeof text !== 'string') {
      return { sanitized: '', trojansStripped: 0, boundariesEscaped: 0, defangedCount: 0, rulesTriggered: [] };
    }
    const l1 = BatonInjectionGuard.stripInvisibleTrojans(text);
    const l2 = BatonInjectionGuard.neutralizeBoundaryEscapes(l1.sanitized);
    const l3 = defangHijacks
      ? BatonInjectionGuard.defangInstructionHijacks(l2.sanitized)
      : { sanitized: l2.sanitized, count: 0, rulesTriggered: [] };

    return {
      sanitized: l3.sanitized,
      trojansStripped: l1.count,
      boundariesEscaped: l2.count,
      defangedCount: l3.count,
      rulesTriggered: l3.rulesTriggered,
    };
  }

  static computeSafeFence(content, fenceChar = '`', minLen = 3) {
    const str = String(content || '');
    const escaped = fenceChar.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`${escaped}+`, 'g');
    let maxRun = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      if (m[0].length > maxRun) maxRun = m[0].length;
    }
    return fenceChar.repeat(Math.max(minLen, maxRun + 1));
  }

  static check(diffOrText, defaultFilePath = 'unknown') {
    if (!diffOrText || typeof diffOrText !== 'string') return [];
    const violations = [];
    const lines = diffOrText.split(/\r?\n/);
    let currentFile = defaultFilePath;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('+++ b/')) {
        currentFile = line.slice(6).trim();
        continue;
      }
      if (line.startsWith('-')) continue;

      if (BatonInjectionGuard.DEFANGED_TOKEN_REGEX.test(line)) {
        violations.push({
          type: 'PROMPT_INJECTION_ARTIFACT',
          filePath: currentFile,
          line: i + 1,
          snippet: line.replace(/^\+/, '').trim(),
        });
      } else if (!/\.(?:md|markdown|txt|rst|adoc)$/i.test(String(currentFile || ''))) {
        BatonInjectionGuard.INVISIBLE_TROJAN_REGEX.lastIndex = 0;
        if (BatonInjectionGuard.INVISIBLE_TROJAN_REGEX.test(line)) {
          violations.push({
            type: 'UNICODE_TROJAN_SOURCE',
            filePath: currentFile,
            line: i + 1,
            snippet: '[Invisible BiDi / Unicode Tag Trojan character detected]',
          });
        }
      }
    }
    return violations;
  }
}

/**
 * Task 4.3: 4-Pillar Safety Guard Engine & Self-Healing Prompt Generator
 * (SRS C-13, UX-04 / TC-GUARD-01, TC-GUARD-02, TC-UX-05 + v1.3.0 BatonInjectionGuard)
 */
