<!-- vicem-i18n: lang=ko source=README.md version=1.5.0 -->
# Vicem
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-rakkunn-vicem-2aa76e9f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-rakkunn-vicem-2aa76e9f)


Zero-dependency, zero-network AI 에이전트 컨텍스트 압축 및 세션 핸드오프 도구 (CLI · MCP 서버 · 로컬 GUI).  
활성 코딩 세션의 순 유효 토큰을 85.6–92.4% 줄이고, `.vicem/BATON.md`로 Claude Code, Codex, Cursor, Windsurf, Gemini CLI, Antigravity IDE 간 작업을 이어갑니다.

<!-- vicem-i18n-switcher:start -->
<p align="left">
  <a href="../../README.md">English</a> ·
  <strong>한국어</strong> ·
  <a href="./README.ja.md">日本語</a> ·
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

## 빠른 시작

```bash
# 로컬 핸드오프 GUI 실행
npx -y vicem-cli gui

# 현재 세션 압축 후 대상 에이전트로 인계
npx -y vicem-cli codex
npx -y vicem-cli claude
npx -y vicem-cli cursor

# MCP 서버 등록
claude mcp add vicem -- npx -y vicem-cli mcp
codex mcp add vicem -- npx -y vicem-cli mcp
```

## 주요 명령어

```bash
vicem self        # 현재 세션 컨텍스트 압축
vicem back        # 이전 에이전트로 복귀 및 임시 규칙 언마운트
vicem xray        # AI 준비도·토큰 낭비·보안 진단
vicem map         # 가역 전체 리포지토리 구조 맵 생성
vicem stats       # 캐시 적중률(CHR), 순 토큰 절감률(NTR) 확인
vicem doctor      # 로컬 에이전트 및 환경 진단
```

## 핵심 동작

- **가역 AST 스켈레톤화**: 시그니처와 `[pure]` / `[effects: ...]` / `[unknown]` 태그만 남기고 본문은 `.vicem/ledger.json`에 저장합니다. 필요 시 `vicem_rehydrate(file, symbol)`로 원본을 복원합니다.
- **실시간 출력 마스킹**: `PostToolUse` 훅(`vicem init --agent-hooks`)으로 긴 `Bash`/`Read` 출력을 `.vicem/raw/`에 보관하고 핵심만 남깁니다.
- **로컬 보안 가드**: 정규식·엔트로피 기반 시크릿 마스킹, 간접 프롬프트 인젝션 방어, 외부 네트워크 호출 0회.

## 검증 및 문서

```bash
shasum -a 256 -c SHA256SUMS
node --test test/*.test.mjs
```

- 전체 영문 문서: [README.md](../../README.md)
- 벤치마크: [docs/BENCHMARK.md](../../docs/BENCHMARK.md) · 호환성: [docs/COMPATIBILITY.md](../../docs/COMPATIBILITY.md) · 보안: [SECURITY.md](../../SECURITY.md)
