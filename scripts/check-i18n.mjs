#!/usr/bin/env node
/**
 * Vicem Multi-Language README Parity & Drift Validator (Zero-Dependency)
 * Verifies English default README.md + 10 localized READMEs in docs/i18n/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

export const SUPPORTED_I18N_LANGS = [
  'ko',
  'ja',
  'zh-CN',
  'zh-TW',
  'es',
  'fr',
  'de',
  'pt-BR',
  'ru',
  'hi',
];

const REQUIRED_ANCHORS = [
  'vicem xray',
  'vicem map',
  'vicem stats',
  'SHA256SUMS',
];

function extractLocalPaths(markdown) {
  const found = [];
  // HTML attributes: href="...", src="...", srcset="..."
  const attrRegex = /\b(?:href|src|srcset)="([^"]+)"/g;
  let m;
  while ((m = attrRegex.exec(markdown)) !== null) {
    found.push(m[1]);
  }
  // Markdown links: [text](target)
  const mdRegex = /\]\(([^)\s]+)\)/g;
  while ((m = mdRegex.exec(markdown)) !== null) {
    found.push(m[1]);
  }
  return found.filter(
    (p) =>
      !p.startsWith('http://') &&
      !p.startsWith('https://') &&
      !p.startsWith('mailto:') &&
      !p.startsWith('#')
  );
}

export function validateI18n(repoRoot = REPO_ROOT) {
  const errors = [];
  const pkgPath = path.join(repoRoot, 'package.json');
  const pkgVersion = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version;

  const docsToCheck = [
    { lang: 'en', relPath: 'README.md', isDefault: true },
    ...SUPPORTED_I18N_LANGS.map((lang) => ({
      lang,
      relPath: path.join('docs', 'i18n', `README.${lang}.md`),
      isDefault: false,
    })),
  ];

  for (const doc of docsToCheck) {
    const absPath = path.join(repoRoot, doc.relPath);
    if (!fs.existsSync(absPath)) {
      errors.push(`Missing file: ${doc.relPath}`);
      continue;
    }
    const content = fs.readFileSync(absPath, 'utf8');

    // 1. Version metadata header on localized files
    if (!doc.isDefault) {
      const headerMatch = content.match(
        /^<!--\s*vicem-i18n:\s*lang=([A-Za-z-]+)\s+source=README\.md\s+version=([0-9]+\.[0-9]+\.[0-9]+)\s*-->/
      );
      if (!headerMatch) {
        errors.push(`${doc.relPath}: missing or malformed vicem-i18n metadata header`);
      } else {
        if (headerMatch[1] !== doc.lang) {
          errors.push(`${doc.relPath}: header lang=${headerMatch[1]} does not match expected ${doc.lang}`);
        }
        if (headerMatch[2] !== pkgVersion) {
          errors.push(`${doc.relPath}: header version=${headerMatch[2]} lags behind package.json (${pkgVersion})`);
        }
      }
    }

    // 2. Language switcher presence & completeness
    const swStart = content.indexOf('<!-- vicem-i18n-switcher:start -->');
    const swEnd = content.indexOf('<!-- vicem-i18n-switcher:end -->');
    if (swStart === -1 || swEnd === -1 || swEnd <= swStart) {
      errors.push(`${doc.relPath}: missing vicem-i18n-switcher block`);
    } else {
      const switcher = content.slice(swStart, swEnd);
      for (const other of SUPPORTED_I18N_LANGS) {
        if (other === doc.lang) continue;
        if (!switcher.includes(`README.${other}.md`)) {
          errors.push(`${doc.relPath}: language switcher missing link to README.${other}.md`);
        }
      }
      if (!doc.isDefault && !switcher.includes('../../README.md')) {
        errors.push(`${doc.relPath}: language switcher missing link to ../../README.md`);
      }
    }

    // 3. Relative link target existence
    const docDir = path.dirname(absPath);
    for (const rawTarget of extractLocalPaths(content)) {
      const cleanTarget = rawTarget.split('#')[0].split('?')[0];
      if (!cleanTarget) continue;
      const resolved = path.resolve(docDir, cleanTarget);
      if (!fs.existsSync(resolved)) {
        errors.push(`${doc.relPath}: broken relative link "${rawTarget}"`);
      }
    }

    // 4. Required technical anchors
    for (const anchor of REQUIRED_ANCHORS) {
      if (!content.includes(anchor)) {
        errors.push(`${doc.relPath}: missing required anchor "${anchor}"`);
      }
    }
  }

  return { ok: errors.length === 0, version: pkgVersion, languageCount: docsToCheck.length, errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = validateI18n();
  if (!res.ok) {
    process.stderr.write(`[FAIL] Vicem i18n check failed (${res.errors.length} issues):\n`);
    for (const err of res.errors) process.stderr.write(`  - ${err}\n`);
    process.exit(1);
  }
  process.stdout.write(
    `[OK] Vicem i18n check passed (${res.languageCount} languages: EN + ${SUPPORTED_I18N_LANGS.length} translations, v${res.version}).\n`
  );
}
