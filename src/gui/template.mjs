import { VICEM_VERSION } from '../core/index.mjs';

export const HTML_PAGE = `<!DOCTYPE html>
<html lang="en" data-theme="dark" class="simple-view">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Vicem - Tactical Context Relay &amp; Diet Cockpit</title>
<link rel="icon" type="image/png" href="/logo-dark.png" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  :root {
    --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
    --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
    --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
    --spring-snappy: cubic-bezier(0.22, 1.18, 0.32, 1);
    --spring-glide: cubic-bezier(0.22, 1.08, 0.32, 1);
    --radius-sm: 6px;
    --radius-md: 8px;
    --radius-lg: 10px;
  }

  :root[data-theme="dark"] {
    color-scheme: dark;
    --canvas: #090A0D;
    --canvas-glow: radial-gradient(960px circle at 50% 0%, #12171D 0%, #090A0D 72%);
    --win-bg: #0F1115;
    --win-header: #0B0D10;
    --win-elevated: #151920;
    --win-card: #12161C;
    --row-hover: #161B22;
    --row-working: #0F1D18;
    --border-subtle: #1D222B;
    --border-mid: #272E3A;
    --border-strong: #384252;
    --text-primary: #F2F4F8;
    --text-secondary: #9BA3B0;
    --text-muted: #626A78;
    --accent: #10B981;
    --accent-soft: rgba(16, 185, 129, 0.14);
    --accent-border: rgba(16, 185, 129, 0.42);
    --warn: #F59E0B;
    --warn-soft: rgba(245, 158, 11, 0.14);
    --icon-box-bg: #151920;
    --seg-empty: #1C212A;
    --seg-fill: #E2E6EE;
    --seg-working: #10B981;
    --seg-warn: #F59E0B;
    --status-working: #10B981;
    --status-done: #9BA3B0;
    --status-idle: #525966;
    --btn-bg: #151920;
    --btn-bg-hover: #F2F4F8;
    --btn-text-hover: #0B0D10;
    --shadow-win: 0 28px 70px rgba(5, 7, 10, 0.76), 0 0 0 1px rgba(242, 244, 248, 0.04);
    --shadow-pop: 0 18px 42px rgba(5, 7, 10, 0.72);
  }

  :root[data-theme="light"] {
    color-scheme: light;
    --canvas: #E6E9EF;
    --canvas-glow: radial-gradient(960px circle at 50% 0%, #F4F6F9 0%, #E6E9EF 75%);
    --win-bg: #F8F9FB;
    --win-header: #EFF2F6;
    --win-elevated: #EAEFF5;
    --win-card: #F2F4F8;
    --row-hover: #EEF1F6;
    --row-working: #E8F6F0;
    --border-subtle: #DCE1E9;
    --border-mid: #C8D0DC;
    --border-strong: #9AA6B8;
    --text-primary: #11141A;
    --text-secondary: #495160;
    --text-muted: #768092;
    --accent: #059669;
    --accent-soft: rgba(5, 150, 105, 0.12);
    --accent-border: rgba(5, 150, 105, 0.42);
    --warn: #D97706;
    --warn-soft: rgba(217, 119, 6, 0.12);
    --icon-box-bg: #EFF2F6;
    --seg-empty: #DCE1E9;
    --seg-fill: #1A1F29;
    --seg-working: #059669;
    --seg-warn: #D97706;
    --status-working: #059669;
    --status-done: #495160;
    --status-idle: #9AA6B8;
    --btn-bg: #F8F9FB;
    --btn-bg-hover: #11141A;
    --btn-text-hover: #F8F9FB;
    --shadow-win: 0 24px 60px rgba(17, 20, 26, 0.12), 0 2px 10px rgba(17, 20, 26, 0.05);
    --shadow-pop: 0 16px 36px rgba(17, 20, 26, 0.16);
  }

  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    -webkit-font-smoothing: antialiased;
  }

  html.no-anim *,
  html.no-anim *::before,
  html.no-anim *::after {
    animation-duration: 0s !important;
    animation-delay: 0s !important;
    transition-duration: 0s !important;
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 120ms !important;
      transform: none !important;
    }
  }

  body {
    background: var(--canvas);
    background-image: var(--canvas-glow);
    color: var(--text-primary);
    font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
    font-size: 12.5px;
    line-height: 1.45;
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: clamp(0px, 1.5vw, 18px);
    transition: background-color 180ms ease, color 180ms ease;
  }

  .app-window {
    width: min(1220px, 100%);
    max-width: 100%;
    height: min(920px, calc(100dvh - clamp(0px, 3vw, 36px)));
    max-height: calc(100dvh - clamp(0px, 3vw, 36px));
    display: flex;
    flex-direction: column;
    background: var(--win-bg);
    border: 1px solid var(--border-mid);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-win);
    overflow: hidden;
    position: relative;
    transition: background-color 180ms ease, border-color 180ms ease;
  }

  /* Universal physical press feedback (Emil Kowalski rule: scale 0.97 on :active) */
  button,
  .ws-tab,
  .session-card,
  .pipe-node,
  .rule-chip,
  .symbol-row {
    transition:
      transform 140ms var(--ease-out),
      background-color 150ms ease,
      border-color 150ms ease,
      color 150ms ease,
      opacity 150ms var(--ease-out);
  }

  button:active,
  .ws-tab:active,
  .session-card:active,
  .pipe-node:active,
  .rule-chip:active {
    transform: scale(0.97);
  }

  /* Blur-masked crossfade when switching workspaces or workbench views */
  .crossfade-surface {
    transition: filter 160ms var(--ease-out), opacity 160ms var(--ease-out);
  }
  .crossfade-surface.is-transitioning {
    filter: blur(2px);
    opacity: 0.65;
  }

  /* ==========================================================================
     1. TOPBAR: PROJECT SWITCHER + ADD WORKSPACE POPOVER + GAMIFIED XP HUD
     ========================================================================== */
  .win-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 52px;
    padding: 8px 18px;
    background: var(--win-header);
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
    position: relative;
    z-index: 30;
  }

  .brand-cluster {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .official-logo-box {
    width: 28px;
    height: 28px;
    flex-shrink: 0;
    background: var(--icon-box-bg);
    border: 1px solid var(--border-mid);
    border-radius: var(--radius-sm);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2px;
  }

  .official-logo-box img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    filter: contrast(1.35) brightness(1.15);
  }
  :root[data-theme="light"] .official-logo-box img {
    filter: contrast(1.4) brightness(0.85);
  }

  .brand-name-wrap {
    display: flex;
    align-items: baseline;
    gap: 6px;
    flex-shrink: 0;
  }

  .brand-name {
    font-weight: 700;
    font-size: 14px;
    letter-spacing: -0.02em;
    color: var(--text-primary);
  }

  .brand-ver {
    font-family: "IBM Plex Mono", monospace;
    font-size: 10px;
    color: var(--accent);
    font-weight: 600;
  }

  .ws-switcher-bar {
    display: flex;
    align-items: center;
    gap: 5px;
    padding-left: 10px;
    border-left: 1px solid var(--border-subtle);
    overflow-x: auto;
    scrollbar-width: none;
    min-width: 0;
  }
  .ws-switcher-bar::-webkit-scrollbar {
    display: none;
  }

  .ws-tab {
    height: 28px;
    padding: 0 10px;
    background: var(--win-bg);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    color: var(--text-secondary);
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  @media (hover: hover) and (pointer: fine) {
    .ws-tab:hover {
      color: var(--text-primary);
      border-color: var(--border-mid);
      background: var(--win-elevated);
    }
  }

  .ws-tab.active {
    background: var(--accent-soft);
    color: var(--text-primary);
    border-color: var(--accent-border);
    font-weight: 600;
  }

  .ws-sync-dot {
    width: 6px;
    height: 6px;
    border-radius: 99px;
    background: var(--border-strong);
    flex-shrink: 0;
  }
  .ws-sync-dot.synced {
    background: var(--accent);
  }

  .ws-branch-mini {
    font-size: 9.5px;
    color: var(--text-muted);
  }
  .ws-tab.active .ws-branch-mini {
    color: var(--accent);
  }

  .add-ws-btn {
    height: 28px;
    padding: 0 9px;
    background: transparent;
    border: 1px dashed var(--border-mid);
    border-radius: var(--radius-sm);
    color: var(--text-secondary);
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }
  @media (hover: hover) and (pointer: fine) {
    .add-ws-btn:hover {
      color: var(--text-primary);
      border-color: var(--text-secondary);
      background: var(--win-elevated);
    }
  }

  /* Origin-Aware Add Project Popover (Emil Kowalski recipe: scale(0.95) + opacity 0, transform-origin top left) */
  .ws-popover {
    position: absolute;
    top: 48px;
    left: 140px;
    width: min(440px, calc(100vw - 32px));
    background: var(--win-elevated);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-pop);
    padding: 12px;
    z-index: 80;
    transform-origin: top left;
    opacity: 0;
    transform: scale(0.95);
    pointer-events: none;
    transition: opacity 180ms var(--ease-out), transform 180ms var(--ease-out);
  }

  .ws-popover.open {
    opacity: 1;
    transform: scale(1);
    pointer-events: auto;
  }

  .ws-pop-title {
    font-size: 11px;
    font-weight: 600;
    color: var(--text-primary);
    margin-bottom: 8px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .ws-pop-form {
    display: flex;
    gap: 6px;
    margin-bottom: 10px;
  }

  .ws-pop-input {
    flex: 1;
    height: 30px;
    padding: 0 10px;
    background: var(--win-bg);
    border: 1px solid var(--border-mid);
    border-radius: var(--radius-sm);
    color: var(--text-primary);
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    outline: none;
  }
  .ws-pop-input:focus {
    border-color: var(--accent);
  }

  .ws-pop-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 180px;
    overflow-y: auto;
  }

  .ws-pop-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 8px;
    background: var(--win-bg);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    cursor: pointer;
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    color: var(--text-secondary);
    text-align: left;
  }
  @media (hover: hover) and (pointer: fine) {
    .ws-pop-item:hover {
      border-color: var(--accent-border);
      color: var(--text-primary);
    }
  }

  /* Kinetic Telemetry HUD & Action Toast (Game-Grade Motion, Zero Game Jargon) */
  .topbar-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
    position: relative;
  }

  .diet-meter-hud {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 30px;
    padding: 0 10px;
    background: var(--win-bg);
    border: 1px solid var(--border-mid);
    border-radius: var(--radius-sm);
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    position: relative;
    overflow: hidden;
  }

  .diet-meter-hud::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(110deg, transparent 25%, rgba(16, 185, 129, 0.18) 50%, transparent 75%);
    transform: translateX(-120%);
    pointer-events: none;
  }
  .diet-meter-hud.pulse-sheen::after {
    animation: sheenSweep 560ms var(--ease-out);
  }

  @keyframes sheenSweep {
    0% { transform: translateX(-120%); }
    100% { transform: translateX(120%); }
  }

  .ast-count-badge {
    color: var(--accent);
    font-weight: 600;
    letter-spacing: -0.01em;
    font-variant-numeric: tabular-nums;
  }

  .diet-bar-wrap {
    width: 64px;
    height: 6px;
    background: var(--seg-empty);
    border-radius: 99px;
    overflow: hidden;
    position: relative;
  }

  /* Hardware-accelerated clip-path compression ratio bar */
  .diet-bar-fill {
    position: absolute;
    inset: 0;
    background: var(--accent);
    clip-path: inset(0 50% 0 0);
    transition: clip-path 380ms var(--spring-glide);
  }

  .diet-pct-val {
    color: var(--text-primary);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .combo-pill {
    height: 30px;
    padding: 0 9px;
    background: var(--accent-soft);
    border: 1px solid var(--accent-border);
    border-radius: var(--radius-sm);
    color: var(--accent);
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-variant-numeric: tabular-nums;
    transition: transform 240ms var(--spring-snappy), border-color 180ms ease;
  }
  .combo-pill.bump {
    transform: scale(1.045);
  }

  /* Kinetic Spring Action Toast */
  .action-toast {
    position: absolute;
    top: 38px;
    right: 68px;
    background: var(--accent);
    color: #090A0D;
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    font-weight: 700;
    padding: 4px 10px;
    border-radius: var(--radius-sm);
    pointer-events: none;
    opacity: 0;
    transform: translate3d(0, 8px, 0) scale(0.92);
    transition: opacity 220ms var(--ease-out), transform 280ms var(--spring-snappy);
    z-index: 90;
    white-space: nowrap;
    box-shadow: 0 10px 24px rgba(16, 185, 129, 0.28);
  }
  .action-toast.show {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }

  .theme-btn {
    height: 30px;
    padding: 0 9px;
    background: var(--win-bg);
    border: 1px solid var(--border-mid);
    border-radius: var(--radius-sm);
    color: var(--text-secondary);
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }
  .kbd {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: 4px;
    border: 1px solid var(--border-mid);
    background: var(--win-elevated);
    font-size: 10px;
    line-height: 1;
    color: var(--text-muted);
  }
  #handoff-review[open] {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  #handoff-review .review-scroll-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding-right: 4px;
  }
  #handoff-review .review-actions {
    display: flex;
    gap: 10px;
    justify-content: flex-end;
    padding-top: 12px;
    border-top: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }
  @media (hover: hover) and (pointer: fine) {
    .theme-btn:hover {
      color: var(--text-primary);
      border-color: var(--border-strong);
    }
  }

  /* ==========================================================================
     2. SOURCE SESSION SELECTOR & RELAY GOAL DECK
     ========================================================================== */
  .session-deck {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 18px;
    background: var(--win-bg);
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
    max-width: 100%;
    overflow-x: hidden;
  }

  .session-strip-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 12px;
    min-width: 0;
  }

  .session-strip-label {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 8px;
    min-width: 0;
    max-width: 100%;
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    color: var(--text-secondary);
  }

  .project-path-pill {
    color: var(--text-primary);
    font-weight: 600;
    background: var(--win-elevated);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    padding: 1px 7px;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .session-cards {
    display: flex;
    align-items: stretch;
    gap: 8px;
    overflow-x: auto;
    scrollbar-width: none;
    padding-bottom: 2px;
  }
  .session-cards::-webkit-scrollbar {
    display: none;
  }

  @keyframes cardCascadeIn {
    0% {
      opacity: 0;
      transform: translate3d(0, 6px, 0) scale(0.97);
    }
    100% {
      opacity: 1;
      transform: translate3d(0, 0, 0) scale(1);
    }
  }

  .session-card {
    min-width: 210px;
    max-width: 280px;
    padding: 7px 10px;
    background: var(--win-card);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 3px;
    flex-shrink: 0;
    text-align: left;
    position: relative;
    overflow: hidden;
    animation: cardCascadeIn 260ms var(--ease-out) backwards;
    animation-delay: calc(var(--idx, 0) * 32ms);
  }

  @media (hover: hover) and (pointer: fine) {
    .session-card:hover {
      border-color: var(--border-strong);
      background: var(--row-hover);
      transform: translate3d(0, -1px, 0);
    }
  }

  .session-card:active {
    transform: scale(0.96);
  }

  .session-card.selected {
    background: var(--row-working);
    border-color: var(--accent);
    box-shadow: 0 0 18px rgba(16, 185, 129, 0.12);
  }

  .sc-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    font-family: "IBM Plex Mono", monospace;
    font-size: 10.5px;
  }

  .sc-agent {
    font-weight: 600;
    color: var(--text-primary);
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  @keyframes beaconPulse {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.06); opacity: 0.86; }
  }

  .sc-source-tag {
    font-size: 9.5px;
    padding: 1px 5px;
    border-radius: 4px;
    background: var(--accent);
    color: #090A0D;
    font-weight: 700;
    animation: beaconPulse 2.2s ease-in-out infinite;
  }

  .sc-ago {
    color: var(--text-muted);
    font-size: 10px;
  }

  .sc-title {
    font-size: 11.5px;
    color: var(--text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .session-card.selected .sc-title {
    color: var(--text-primary);
  }

  /* Goal Input + Route Bar */
  .goal-route-row {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 12px;
  }

  .prompt-input-wrap {
    position: relative;
    display: flex;
    align-items: center;
    min-width: 0;
  }

  .prompt-prefix {
    position: absolute;
    left: 10px;
    font-family: "IBM Plex Mono", monospace;
    font-size: 10px;
    font-weight: 600;
    color: var(--accent);
    pointer-events: none;
  }

  .prompt-input {
    width: 100%;
    height: 32px;
    padding: 0 58px 0 58px;
    background: var(--win-header);
    border: 1px solid var(--border-mid);
    border-radius: var(--radius-sm);
    color: var(--text-primary);
    font-family: "Plus Jakarta Sans", sans-serif;
    font-size: 12.5px;
    font-weight: 500;
    outline: none;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: border-color 150ms ease;
  }
  .prompt-input:focus {
    border-color: var(--accent);
  }

  .prompt-edit-hint {
    position: absolute;
    right: 9px;
    font-family: "IBM Plex Mono", monospace;
    font-size: 10px;
    color: var(--text-muted);
    pointer-events: none;
  }

  .relay-route-pill {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 32px;
    padding: 0 11px;
    background: var(--win-header);
    border: 1px solid var(--border-mid);
    border-radius: var(--radius-sm);
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    flex-shrink: 0;
    transition: border-color 180ms ease, box-shadow 180ms ease;
  }
  .relay-route-pill.route-active {
    border-color: var(--accent);
    box-shadow: 0 0 16px rgba(16, 185, 129, 0.16);
  }

  .route-from {
    color: var(--accent);
    font-weight: 600;
  }
  .route-arrow {
    color: var(--text-muted);
    display: inline-block;
    transition: transform 200ms var(--spring-snappy), color 180ms ease;
  }
  .relay-route-pill.route-active .route-arrow {
    color: var(--accent);
    transform: translateX(3px);
  }
  .route-to {
    color: var(--text-secondary);
    font-weight: 600;
    transition: color 160ms ease;
  }
  .route-to.locked {
    color: var(--text-primary);
  }

  /* ==========================================================================
     3. LIVE 4-NODE CORE PIPELINE STEPPER (WITH SLIDING GLIDER & PULSE WAVE)
     ========================================================================== */
  .pipeline-bar {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    padding: 8px 18px;
    background: var(--win-header);
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
    position: relative;
  }

  /* Physical Sliding Glider Highlight Cursor (Game Menu / Layout Projection Feel) */
  .pipe-glider {
    position: absolute;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    border: 1.5px solid var(--accent);
    background: var(--row-working);
    border-radius: var(--radius-md);
    box-shadow: 0 0 22px rgba(16, 185, 129, 0.15);
    pointer-events: none;
    z-index: 1;
    opacity: 0;
    transition:
      transform 280ms var(--spring-glide),
      width 280ms var(--spring-glide),
      height 280ms var(--spring-glide),
      opacity 180ms ease;
  }
  .pipe-glider.visible {
    opacity: 1;
  }

  @keyframes nodeWaveBounce {
    0% { transform: scale(1); }
    45% { transform: scale(1.032); border-color: var(--accent); }
    100% { transform: scale(1); }
  }

  .pipe-node {
    padding: 7px 10px;
    background: var(--win-bg);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 3px;
    text-align: left;
    position: relative;
    z-index: 2;
  }

  @media (hover: hover) and (pointer: fine) {
    .pipe-node:hover {
      border-color: var(--border-strong);
      background: var(--win-elevated);
      transform: translate3d(0, -1px, 0);
    }
  }

  .pipe-node.active-tab {
    background: transparent;
    border-color: transparent;
  }

  .pipe-node.wave-hit {
    animation: nodeWaveBounce 340ms var(--spring-snappy);
  }

  /* Animated Signal Connector Line Between Pipeline Stages */
  .pipe-node:not(:last-child)::after {
    content: "";
    position: absolute;
    top: 50%;
    right: -11px;
    width: 10px;
    height: 2px;
    background: linear-gradient(90deg, var(--accent) 50%, transparent 50%);
    background-size: 6px 2px;
    opacity: 0.55;
    animation: packetFlow 900ms linear infinite;
    pointer-events: none;
  }

  @keyframes packetFlow {
    0% { background-position: 0 0; }
    100% { background-position: 12px 0; }
  }

  .pipe-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
  }

  .pipe-title {
    font-weight: 600;
    color: var(--text-primary);
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .pipe-badge {
    font-size: 9.5px;
    padding: 1px 5px;
    border-radius: 4px;
    background: var(--win-elevated);
    border: 1px solid var(--border-mid);
    color: var(--text-secondary);
    font-variant-numeric: tabular-nums;
  }
  .pipe-badge.ok {
    background: var(--accent-soft);
    border-color: var(--accent-border);
    color: var(--accent);
    font-weight: 600;
  }
  .pipe-badge.warn {
    background: var(--warn-soft);
    border-color: var(--warn);
    color: var(--warn);
  }

  .pipe-sub {
    font-family: "IBM Plex Mono", monospace;
    font-size: 10.5px;
    color: var(--text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-variant-numeric: tabular-nums;
  }

  /* Interactive Core Workbench Drawer */
  .workbench-drawer {
    display: none;
    flex-direction: column;
    gap: 8px;
    padding: 10px 18px;
    background: var(--win-elevated);
    border-bottom: 1px solid var(--border-mid);
    max-height: 225px;
    overflow-y: auto;
    flex-shrink: 0;
  }

  .workbench-drawer.open {
    display: flex;
  }

  .wb-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .wb-title {
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    font-weight: 600;
    color: var(--accent);
  }

  .wb-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .wb-grid-2 {
    display: grid;
    grid-template-columns: 1.2fr 1fr;
    gap: 12px;
  }

  .wb-box {
    background: var(--win-bg);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    padding: 8px 10px;
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    max-height: 155px;
    overflow-y: auto;
    transition: border-color 220ms ease;
  }

  @keyframes codeUnfoldReveal {
    0% {
      opacity: 0.25;
      transform: translate3d(0, 7px, 0) scale(0.985);
      filter: blur(3px);
    }
    100% {
      opacity: 1;
      transform: translate3d(0, 0, 0) scale(1);
      filter: blur(0);
    }
  }

  .wb-box.rehydrate-flash {
    border-color: var(--accent);
    animation: codeUnfoldReveal 280ms var(--spring-snappy);
  }

  .wb-box-title {
    font-size: 10px;
    color: var(--text-muted);
    margin-bottom: 6px;
    font-weight: 600;
  }

  .prompt-list-item {
    padding: 4px 0;
    border-bottom: 1px solid var(--border-subtle);
    color: var(--text-secondary);
    font-size: 11px;
  }
  .prompt-list-item:last-child {
    border-bottom: none;
  }

  .symbol-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px 6px;
    border-radius: 4px;
    cursor: pointer;
    color: var(--text-secondary);
  }
  @media (hover: hover) and (pointer: fine) {
    .symbol-row:hover {
      background: var(--row-hover);
      color: var(--text-primary);
      transform: translate3d(3px, 0, 0);
    }
  }
  .symbol-row.active-sym {
    background: var(--row-working);
    color: var(--text-primary);
    border-left: 2px solid var(--accent);
  }

  .rehydrate-btn {
    padding: 2px 7px;
    font-family: "IBM Plex Mono", monospace;
    font-size: 10px;
    background: var(--accent-soft);
    border: 1px solid var(--accent-border);
    border-radius: 4px;
    color: var(--accent);
    cursor: pointer;
    flex-shrink: 0;
  }

  .code-preview-pre {
    font-family: "IBM Plex Mono", monospace;
    font-size: 10.5px;
    line-height: 1.45;
    color: var(--text-secondary);
    white-space: pre-wrap;
    word-break: break-word;
  }

  .rule-chip-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .rule-chip {
    padding: 4px 8px;
    background: var(--win-bg);
    border: 1px solid var(--border-mid);
    border-radius: var(--radius-sm);
    font-family: "IBM Plex Mono", monospace;
    font-size: 10.5px;
    color: var(--text-secondary);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .rule-chip.mounted {
    background: var(--accent-soft);
    border-color: var(--accent-border);
    color: var(--text-primary);
  }

  /* ==========================================================================
     4. AGENT PROCESS & RELAY TABLE (PROJECT-SCOPED + EXPLICIT FROM/TO)
     ========================================================================== */
  .table-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 18px;
    background: var(--win-header);
    border-bottom: 1px solid var(--border-subtle);
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    flex-shrink: 0;
  }

  .filter-pills {
    display: flex;
    align-items: center;
    gap: 6px;
    position: relative;
  }

  .filter-glider {
    position: absolute;
    top: 0;
    left: 0;
    height: 24px;
    width: 0;
    background: var(--win-elevated);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    pointer-events: none;
    z-index: 1;
    transition:
      transform 260ms var(--spring-glide),
      width 260ms var(--spring-glide);
  }

  .filter-pill {
    height: 24px;
    padding: 0 9px;
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
    color: var(--text-secondary);
    font-family: "IBM Plex Mono", monospace;
    font-size: 10.5px;
    cursor: pointer;
    position: relative;
    z-index: 2;
  }
  .filter-pill.active {
    color: var(--text-primary);
    font-weight: 600;
  }

  .table-viewport {
    flex: 1 1 auto;
    overflow-y: auto;
    overflow-x: hidden;
    min-height: 0;
  }

  .process-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }

  .col-agent { width: 34%; }
  .col-state { width: 12%; }
  .col-quota { width: 25%; }
  .col-seen  { width: 10%; }
  .col-act   { width: 19%; }

  .process-table thead th {
    position: sticky;
    top: 0;
    z-index: 5;
    background: var(--win-header);
    padding: 7px 10px;
    text-align: left;
    font-family: "IBM Plex Mono", monospace;
    font-size: 10.5px;
    font-weight: 500;
    color: var(--text-muted);
    border-bottom: 1px solid var(--border-subtle);
    white-space: nowrap;
  }

  .process-table thead th:first-child { padding-left: 18px; }
  .process-table thead th:last-child { padding-right: 18px; text-align: right; }
  .process-table thead th.num-col { text-align: right; }

  .process-table tbody tr {
    border-bottom: 1px solid var(--border-subtle);
    transition: background-color 140ms ease;
  }
  @media (hover: hover) and (pointer: fine) {
    .process-table tbody tr:hover {
      background: var(--row-hover);
    }
  }
  .process-table tbody tr.is-working {
    background: var(--row-working);
  }

  .process-table td {
    padding: 8px 10px;
    vertical-align: middle;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .process-table td:first-child { padding-left: 18px; }
  .process-table td:last-child { padding-right: 18px; text-align: right; }

  .agent-cell {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .agent-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1;
  }

  .agent-title-row {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .agent-name {
    font-weight: 600;
    font-size: 12.5px;
    color: var(--text-primary);
  }

  .in-proj-badge {
    font-family: "IBM Plex Mono", monospace;
    font-size: 9.5px;
    font-weight: 600;
    color: var(--accent);
    background: var(--accent-soft);
    border: 1px solid var(--accent-border);
    border-radius: 4px;
    padding: 0 5px;
    flex-shrink: 0;
  }

  .model-badge {
    font-family: "IBM Plex Mono", monospace;
    font-size: 10px;
    color: var(--text-muted);
    background: var(--win-elevated);
    border: 1px solid var(--border-subtle);
    border-radius: 4px;
    padding: 0 5px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .agent-path {
    font-family: "IBM Plex Mono", monospace;
    font-size: 10.5px;
    color: var(--text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .state-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
  }
  .state-sq {
    width: 6px;
    height: 6px;
    border-radius: 2px;
  }
  .state-sq.Working { background: var(--status-working); }
  .state-sq.Done { background: var(--status-done); }
  .state-sq.Idle { background: var(--status-idle); }

  .quota-cell {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-right: 8px;
  }
  .quota-meta {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px;
    font-family: "IBM Plex Mono", monospace;
  }
  .quota-val {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text-primary);
  }
  .quota-val.subtle {
    font-size: 10.5px;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .quota-sub {
    font-size: 10px;
    color: var(--text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .seg-bar {
    display: grid;
    grid-template-columns: repeat(20, 1fr);
    gap: 2px;
    height: 5px;
  }
  .seg {
    background: var(--seg-empty);
    height: 100%;
  }
  .seg.on { background: var(--seg-fill); }
  .seg.on.working { background: var(--seg-working); }
  .seg.on.warn { background: var(--seg-warn); }

  .seen-cell {
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    color: var(--text-secondary);
    text-align: right;
  }

  .act-group {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 5px;
  }

  .set-src-btn {
    height: 26px;
    padding: 0 7px;
    background: transparent;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    color: var(--text-muted);
    font-family: "IBM Plex Mono", monospace;
    font-size: 10px;
    cursor: pointer;
  }
  @media (hover: hover) and (pointer: fine) {
    .set-src-btn:hover {
      color: var(--text-primary);
      border-color: var(--border-strong);
      background: var(--win-elevated);
    }
  }

  .handoff-btn {
    height: 26px;
    padding: 0 10px;
    background: var(--btn-bg);
    border: 1px solid var(--border-mid);
    border-radius: var(--radius-sm);
    color: var(--text-primary);
    font-family: "Plus Jakarta Sans", sans-serif;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  @media (hover: hover) and (pointer: fine) {
    .handoff-btn:hover {
      background: var(--btn-bg-hover);
      color: var(--btn-text-hover);
      border-color: var(--btn-bg-hover);
    }
  }

  .holding-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 26px;
    padding: 0 10px;
    border: 1px solid var(--accent-border);
    border-radius: var(--radius-sm);
    background: var(--accent-soft);
    color: var(--accent);
    font-family: "IBM Plex Mono", monospace;
    font-size: 10.5px;
    font-weight: 600;
  }

  /* ==========================================================================
     5. COMMAND FOOTER
     ========================================================================== */
  .win-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 44px;
    padding: 6px 18px;
    background: var(--win-header);
    border-top: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .footer-cmds {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-wrap: wrap;
  }

  .cmd-btn {
    height: 28px;
    padding: 0 9px;
    background: var(--win-bg);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    color: var(--text-secondary);
    font-family: "Plus Jakarta Sans", sans-serif;
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
  }
  @media (hover: hover) and (pointer: fine) {
    .cmd-btn:hover {
      color: var(--text-primary);
      border-color: var(--border-mid);
    }
  }
  .cmd-btn.active-toggle {
    color: var(--text-primary);
    border-color: var(--accent-border);
    background: var(--accent-soft);
  }

  .kbd {
    font-family: "IBM Plex Mono", monospace;
    font-size: 10px;
    color: var(--text-muted);
  }

  .footer-receipt {
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex: 1;
    text-align: right;
  }

  @media (max-width: 920px) {
    .pipeline-bar {
      grid-template-columns: repeat(2, 1fr);
    }
    .wb-grid-2 {
      grid-template-columns: 1fr;
    }
    .col-seen, .th-seen, .seen-cell {
      display: none;
    }
    .col-agent { width: 38%; }
    .col-state { width: 13%; }
    .col-quota { width: 27%; }
    .col-act   { width: 22%; }
  }

  @media (max-width: 640px) {
    body { padding: 0; }
    .app-window {
      width: 100%;
      height: 100dvh;
      max-height: 100dvh;
      border-radius: 0;
      border: none;
    }
    .goal-route-row {
      grid-template-columns: 1fr;
    }
    .col-state, .th-state, .td-state, .set-src-btn {
      display: none;
    }
    .col-agent { width: 44%; }
    .col-quota { width: 34%; }
    .col-act   { width: 22%; }
  }

  .simple-view .pipeline-bar, .simple-view .table-toolbar, .simple-view .table-viewport,
  .simple-view .combo-pill, .simple-view .diet-meter-hud, .simple-view .footer-cmds, .simple-view .workbench-drawer { display:none; }
  .continue-card { margin:20px 24px; padding:24px; border:1px solid var(--border); border-radius:16px; }
  .continue-card h1 { font-size:24px; margin-bottom:8px; }
  .continue-card p { color:var(--text-muted); margin:10px 0 20px; }
  .continue-card select, .continue-card button { padding:12px 16px; border-radius:8px; }
  .continue-card button:focus-visible, dialog button:focus-visible { outline:3px solid #6d9eff; outline-offset:3px; }
  #simple-result { white-space:pre-wrap; margin-top:16px; line-height:1.6; }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation:none !important; transition:none !important; } }

  body { display:block; padding:36px 24px; background:var(--canvas); font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; }
  html, body { overflow-x: clip; }
  .app-window { width:100%; max-width:1040px; max-height:none; min-height:0; height:auto; margin:auto; border-radius:20px; overflow-x:clip; box-shadow:0 24px 80px #0002; }
  .app-window > * { flex-shrink:0; }
  .win-topbar { border-radius:20px 20px 0 0; padding:18px 28px; height:auto; min-height:72px; }
  .simple-view .ws-switcher-bar { max-width:300px; }
  .product-intro { padding:46px 40px 30px; }
  .eyebrow { font-size:11px; letter-spacing:.12em; color:var(--accent); font-weight:700; }
  .product-intro h1 { font-size:34px; letter-spacing:-1.2px; line-height:1.35; margin:12px 0; }
  .product-intro p { color:var(--text-secondary); font-size:15px; line-height:1.8; }
  .journey { display:flex; gap:28px; margin-top:28px; font-size:12px; color:var(--text-secondary); }
  .journey b { display:inline-grid; place-items:center; width:24px; height:24px; border-radius:50%; border:1px solid var(--border-mid); margin-right:6px; font-size:11px; }
  .session-deck { margin:0 40px; padding:24px; border:1px solid var(--border-mid); border-radius:14px; background:var(--win-card); }
  .simple-view .relay-route-pill { display:none; }
  .simple-view .session-strip-header { flex-wrap:wrap; gap:10px; }
  .session-cards { margin:16px 0; }
  .prompt-input { min-height:44px; font-size:14px; }
  .continue-card { margin:20px 40px; padding:28px; border:1px solid var(--border-mid); border-radius:14px; background:var(--win-card); }
  .continue-card h2 { font-size:23px; margin-top:10px; letter-spacing:-.5px; }
  .continue-card p { color:var(--text-secondary); font-size:14px; line-height:1.7; margin:8px 0 24px; }
  .continue-card label { display:block; color:var(--text-secondary); font-size:12px; margin-bottom:8px; }
  .continue-card select { min-width:240px; color:var(--text-primary); background:var(--win-bg); border:1px solid var(--border-strong); font:inherit; font-size:14px; margin-right:10px; }
  button { cursor:pointer; }
  .continue-card button, #handoff-review button { border:1px solid var(--border-mid); color:var(--text-primary); background:var(--win-elevated); font:inherit; font-size:13px; font-weight:600; padding:12px 18px; border-radius:8px; }
  #simple-start, #handoff-review #handoff-confirm { background:var(--accent); border-color:var(--accent); color:#062b20; }
  #simple-start:hover, #handoff-confirm:hover { filter:brightness(1.12); }
  button:disabled { background:var(--win-elevated); color:var(--text-muted); opacity:.65; cursor:not-allowed; }
  #simple-result { color:var(--text-secondary); font-size:12px; border-top:1px solid var(--border-subtle); padding-top:18px; margin-top:24px; }
  .app-window > details { margin:20px 40px 32px !important; color:var(--text-secondary); font-size:12px; line-height:1.8; }
  details summary { cursor:pointer; padding:8px 0; }
  #handoff-review { margin:auto; color:var(--text-primary); background:var(--win-bg); border:1px solid var(--border-strong); box-shadow:0 30px 100px #0008; padding:32px !important; }
  #handoff-review::backdrop { background:#050b14b3; backdrop-filter:blur(5px); }
  #handoff-review h2 { font-size:24px; letter-spacing:-.5px; margin-bottom:12px; }
  #handoff-review p { color:var(--text-secondary); font-size:13px; line-height:1.7; }
  #handoff-review-summary { background:var(--win-card); border:1px solid var(--border-subtle); border-radius:10px; padding:20px; line-height:1.8; font-size:14px; }
  #handoff-review details { margin:20px 0; color:var(--text-secondary); font-size:12px; }
  #handoff-review pre { font-size:11px; padding:16px; background:var(--win-card); border-radius:8px; }
  .win-footer { border-radius:0 0 20px 20px; min-height:48px; }
  @media(max-width:680px) { body{padding:12px} .product-intro{padding:28px 22px}.product-intro h1{font-size:27px}.session-deck,.continue-card{margin:16px;padding:20px}.journey{gap:12px;font-size:10px}.continue-card select{width:100%;margin-bottom:12px}.win-topbar{padding:14px}.simple-view .ws-switcher-bar{display:none}.app-window>details{margin:16px !important} }

</style>
</head>
<body>

  <div class="app-window">


    <!-- 1. Topbar: Project Switcher + Add Project Popover + Live Kinetic Compression Telemetry -->
    <header class="win-topbar">
      <div class="brand-cluster">
        <div class="official-logo-box">
          <img id="official-logo" src="/logo-dark.png" alt="Vicem Logo" />
        </div>
        <div class="brand-name-wrap">
          <span class="brand-name">Vicem</span>
          <span class="brand-ver">v${VICEM_VERSION}</span>
        </div>
        <div class="ws-switcher-bar" id="ws-tabs"></div>
        <button class="add-ws-btn" id="btn-add-ws" onclick="toggleAddWorkspacePopover(event)" title="Open or add any project directory">
          <span>+ Project</span>
        </button>
      </div>

      <!-- Origin-Aware Add Project Popover -->
      <div class="ws-popover" id="add-ws-popover">
        <div class="ws-pop-title">
          <span>Switch or Add Project Directory</span>
          <button class="cmd-btn" style="height:22px;padding:0 6px" onclick="closeAddWorkspacePopover()">Close</button>
        </div>
        <form class="ws-pop-form" onsubmit="submitCustomWorkspace(event)">
          <input
            type="text"
            class="ws-pop-input"
            id="custom-ws-input"
            placeholder="Paste path e.g. ~/Documents/my-repo"
          />
          <button type="submit" class="cmd-btn active-toggle" style="height:30px">Open</button>
        </form>
        <div class="wb-box-title">Discovered Workspaces on This Machine</div>
        <div class="ws-pop-list" id="ws-pop-list"></div>
      </div>

      <div class="topbar-right">
        <div class="combo-pill" id="combo-pill" title="Live 4-Stage Context Diet token stream">
          <span id="stat-tokens">Loading...</span>
        </div>
        <div class="diet-meter-hud" id="diet-meter-hud" title="Live AST Skeletonizer &amp; Compression Ratio">
          <span class="ast-count-badge" id="hud-ast-count">0 AST Symbols</span>
          <div class="diet-bar-wrap">
            <div class="diet-bar-fill" id="hud-diet-fill"></div>
          </div>
          <span class="diet-pct-val" id="hud-diet-pct">-0%</span>
        </div>
        <div class="action-toast" id="action-toast">Synced</div>
        <button class="theme-btn" onclick="toggleTheme()" title="Toggle Light / Dark Mode (T)">
          <span id="theme-icon" aria-hidden="true" style="display:inline-flex;align-items:center"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg></span>
          <span id="theme-label">Light</span>
          <span class="kbd">T</span>
        </button>
      </div>
    </header>

    <section class="product-intro"><span class="eyebrow">WORK CONTINUES HERE</span><h1>Pick up where you left off.</h1><p>Choose your conversation, review the handoff, and continue in your next tool.</p><div class="journey"><span><b>1</b> Review your work</span><span><b>2</b> Choose a destination</span><span><b>3</b> Review and hand off</span></div></section>
    <!-- 2. Project Sessions Strip (Explicit Source Selection) & Goal Bar -->
    <section class="session-deck crossfade-surface" id="session-deck">
      <div class="session-strip-header">
        <div class="session-strip-label">
          <span>01 · Source conversation</span>
          <span class="project-path-pill" id="active-project-pill">~/workspace</span>
          <span id="session-count-label">· Select the conversation to continue</span>
        </div>
        <div class="session-strip-label">
          <span id="mounted-status">No rules mounted</span>
        </div>
      </div>

      <div class="session-cards" id="session-cards"></div>

      <div class="goal-route-row">
        <div class="prompt-input-wrap">
          <span class="prompt-prefix">Goal</span>
          <input
            type="text"
            class="prompt-input"
            id="task-input"
            value="Loading session context..."
            placeholder="Type handoff goal or instruction before relaying..."
            onchange="saveCustomGoal(this.value)"
          />
          <span class="prompt-edit-hint">Edit</span>
        </div>

        <div class="relay-route-pill" id="relay-route-pill">
          <span>FROM</span>
          <span class="route-from" id="relay-source">Antigravity</span>
          <span class="route-arrow">-&gt;</span>
          <span class="route-to" id="relay-target">Select target below</span>
        </div>
      </div>
    </section>


    <section class="continue-card" aria-labelledby="continue-title">
      <span class="eyebrow">02 · Choose a destination</span><h2 id="continue-title">Where would you like to continue?</h2>
      <p>Review the goal and next steps before anything is delivered.</p>
      <label for="simple-target">Destination</label>
      <select id="simple-target" aria-label="Target agent"></select>
      <label for="simple-launch" style="margin-top:16px">After delivery</label><select id="simple-launch" onchange="launchMode=this.value"><option value="app">Open the app</option><option value="cli">Open in terminal</option><option value="off">Prepare handoff only</option></select><button id="simple-start" onclick="startSimpleHandoff()">Review handoff <span aria-hidden="true">→</span></button>
      <button onclick="toggleTechnicalDetails()">Technical details</button>
      <div id="platform-support" role="note" style="margin-top:16px;color:var(--text-secondary);font-size:12px"></div><a id="support-evidence" href="https://github.com/RAKKUNN/vicem/actions/runs/41040234570" target="_blank" rel="noopener noreferrer" style="font-size:12px">View CI evidence ↗</a><div id="simple-result" role="status" aria-live="polite">Nothing has been delivered yet. Review the handoff before continuing.</div>
    </section>
    <section id="manual-continuation" class="continue-card" hidden aria-labelledby="manual-title">
      <span class="eyebrow">CONTINUE MANUALLY</span><h2 id="manual-title">Your handoff is saved.</h2>
      <p id="manual-instructions"></p>
      <label for="manual-command">Command · <span id="manual-shell"></span></label>
      <textarea id="manual-command" readonly rows="3" style="width:100%;padding:12px;background:var(--win-bg);color:var(--text-primary);border:1px solid var(--border-mid);border-radius:8px"></textarea>
      <button onclick="copyManualField('manual-command', 'Command')">Copy command</button>
      <label for="manual-prompt" style="margin-top:16px">Start prompt</label>
      <textarea id="manual-prompt" readonly rows="3" style="width:100%;padding:12px;background:var(--win-bg);color:var(--text-primary);border:1px solid var(--border-mid);border-radius:8px"></textarea>
      <button onclick="copyManualField('manual-prompt', 'Start prompt')">Copy start prompt</button>
      <p id="manual-location" style="overflow-wrap:anywhere"></p>
      <div id="manual-copy-status" role="status" aria-live="polite"></div>
    </section>
    <details id="advanced-section" style="margin:12px 24px"><summary>Advanced · compression and history</summary>
      <label for="handoff-budget">Target token budget</label>
      <select id="handoff-budget"><option value="2000">Compact · 2,000</option><option value="4000" selected>Balanced · 4,000</option><option value="8000">Detailed · 8,000</option></select>
      <p>Budgets are targets; inspect the preview before delivery.</p>
      <button onclick="showHandoffHistory()">Handoff history</button>
      <button onclick="removeHandoffRules()">Remove temporary handoff instructions</button>
      <label for="undo-id">Handoff ID to undo</label><input id="undo-id" placeholder="baton-…"><button onclick="undoById()">Undo instruction changes</button>
      <pre id="handoff-history" style="white-space:pre-wrap" aria-live="polite"></pre>
    </details>
    <!-- 3. Live 4-Node Core Pipeline Stepper (With Sliding Layout-Projection Glider) -->
    <section class="pipeline-bar" id="pipeline-bar">
      <div class="pipe-glider" id="pipe-glider"></div>

      <button class="pipe-node" id="pipe-node-1" onclick="selectWorkbenchTab('harvest')">
        <div class="pipe-top">
          <span class="pipe-title">1. Harvest Session</span>
          <span class="pipe-badge ok" id="pipe-badge-1">Active</span>
        </div>
        <div class="pipe-sub" id="pipe-sub-1">Scanning session logs...</div>
      </button>

      <button class="pipe-node" id="pipe-node-2" onclick="selectWorkbenchTab('skeleton')">
        <div class="pipe-top">
          <span class="pipe-title">2. Skeletonize AST</span>
          <span class="pipe-badge ok" id="pipe-badge-2">0 symbols</span>
        </div>
        <div class="pipe-sub" id="pipe-sub-2">Computing AST diet...</div>
      </button>

      <button class="pipe-node" id="pipe-node-3" onclick="selectWorkbenchTab('ledger')">
        <div class="pipe-top">
          <span class="pipe-title">3. Index Ledger &amp; Rules</span>
          <span class="pipe-badge" id="pipe-badge-3">Preview</span>
        </div>
        <div class="pipe-sub" id="pipe-sub-3">.vicem/BATON.md &amp; ledger.json</div>
      </button>

      <button class="pipe-node" id="pipe-node-4" onclick="selectWorkbenchTab('receipt')">
        <div class="pipe-top">
          <span class="pipe-title">4. Relay Verification</span>
          <span class="pipe-badge" id="pipe-badge-4">Ready</span>
        </div>
        <div class="pipe-sub" id="pipe-sub-4">Click Hand off on any target</div>
      </button>
    </section>

    <!-- Interactive Workbench Drawer (Shows Live Internals of Selected Pipeline Stage) -->
    <section class="workbench-drawer crossfade-surface" id="workbench-drawer">
      <div class="wb-header">
        <span class="wb-title" id="wb-title">Pipeline Inspector</span>
        <div class="wb-actions">
          <button class="cmd-btn active-toggle" style="height:24px" onclick="syncDietToDisk()">
            <span>Sync Diet to Disk</span>
          </button>
          <button class="cmd-btn" style="height:24px" onclick="closeWorkbench()">
            <span>Close</span>
          </button>
        </div>
      </div>
      <div id="wb-body"></div>
    </section>

    <!-- 4. Project-Scoped Agent Relay Table -->
    <div class="table-toolbar">
      <div class="filter-pills" id="filter-pills-wrap">
        <div class="filter-glider" id="filter-glider"></div>
        <button class="filter-pill active" id="filter-installed" onclick="setAgentFilter('installed')">Installed &amp; Primary</button>
        <button class="filter-pill" id="filter-project" onclick="setAgentFilter('project')">In This Project</button>
        <button class="filter-pill" id="filter-all" onclick="setAgentFilter('all')">All 12 Platforms</button>
      </div>
      <span id="table-scope-hint" style="color:var(--text-muted)">Showing agents synced with active workspace</span>
    </div>

    <div class="table-viewport crossfade-surface" id="table-viewport">
      <table class="process-table">
        <colgroup>
          <col class="col-agent" />
          <col class="col-state" />
          <col class="col-quota" />
          <col class="col-seen" />
          <col class="col-act" />
        </colgroup>
        <thead>
          <tr>
            <th>Agent &amp; Project Session Context</th>
            <th class="th-state">Role</th>
            <th>Remaining Capacity</th>
            <th class="num-col th-seen">Last Activity</th>
            <th>Source / Target Relay</th>
          </tr>
        </thead>
        <tbody id="agent-rows"></tbody>
      </table>
    </div>

    <!-- 5. Command Bar Footer -->
    <footer class="win-footer">
      <div class="footer-cmds">
        <button class="cmd-btn active-toggle" onclick="syncDietToDisk()">
          <span>Sync Diet &amp; Ledger</span>
          <span class="kbd">R</span>
        </button>
        <button class="cmd-btn" onclick="triggerBack()">
          <span>Return Previous</span>
          <span class="kbd">Z</span>
        </button>
        <button class="cmd-btn" onclick="copyBaton()">
          <span>Copy Baton</span>
          <span class="kbd">C</span>
        </button>
        <button class="cmd-btn" id="btn-inspect" onclick="toggleWorkbenchDrawer()">
          <span>Pipeline Inspector</span>
          <span class="kbd">I</span>
        </button>
        <button class="cmd-btn" id="btn-launch-toggle" onclick="toggleLaunchApp()">
          <span id="launch-label">Launch: Desktop App</span>
        </button>
      </div>
      <div class="footer-receipt" id="status-line">Ready · Click any session card or pipeline node to inspect</div>
    </footer>

  </div>

<dialog id="handoff-review" aria-labelledby="handoff-review-title" style="width:min(800px,90vw);max-height:85vh;padding:24px;border-radius:16px">
  <h2 id="handoff-review-title">Review handoff</h2>
  <p>Check the goal and next steps. Delivery does not confirm that the destination has read them.</p>
  <div class="review-scroll-body">
    <div id="handoff-review-summary" style="white-space:pre-wrap;margin:16px 0"></div>
    <details><summary>View full handoff</summary><pre id="handoff-review-text" style="white-space:pre-wrap;max-height:40vh;overflow:auto"></pre></details>
  </div>
  <div class="review-actions">
    <button onclick="document.getElementById('handoff-review').close()">Back</button>
    <button id="handoff-confirm" onclick="confirmHandoff()">Confirm and deliver</button>
  </div>
</dialog>
<script>
  const CLIENT_GUI_VERSION = 'v18';
  const urlParams = new URLSearchParams(window.location.search);
  const isStaticMode = Boolean(navigator.webdriver || urlParams.get('static') === '1');
  if (isStaticMode) {
    document.documentElement.classList.add('no-anim');
  }

  fetch('/api/support').then(res => { if (!res.ok) throw new Error('Support information unavailable'); return res.json(); }).then(info => { document.getElementById('platform-support').textContent = info.label + ' · ' + info.cli + ' ' + info.desktop; }).catch(() => { document.getElementById('platform-support').textContent = 'Support status unavailable. Desktop auto-launch is not guaranteed; manual continuation is available.'; });
  let state = null;
  let currentTheme = localStorage.getItem('vicem-theme') || 'dark';
  let launchMode = 'app';
  let agentFilter = urlParams.get('all') === '1' ? 'all' : 'installed';
  let activeWorkbenchTab = 'skeleton';
  let workbenchOpen = false;
  let isEditingGoal = false;
  let relayingTargetId = null;
  let rehydratedPreview = null;
  let displayedRawTokens = 0;
  let displayedDietTokens = 0;
  let displayedSymbols = 0;
  let justRehydratedFlash = false;

  function escapeHtml(str) {
    return String(str || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function escapeJsAttr(str) {
    return String(str || '')
      .replaceAll('\\\\', '\\\\\\\\')
      .replaceAll("'", "\\\\'")
      .replaceAll('"', '&quot;')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('\\n', '\\\\n')
      .replaceAll('\\r', '\\\\r');
  }

  function applyTheme(theme) {
    currentTheme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('vicem-theme', theme);
    const logoImg = document.getElementById('official-logo');
    if (logoImg) logoImg.src = theme === 'light' ? '/logo-light.png' : '/logo-dark.png';
    const sunSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
    const moonSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
    document.getElementById('theme-icon').innerHTML = theme === 'light' ? moonSvg : sunSvg;
    document.getElementById('theme-label').textContent = theme === 'light' ? 'Dark' : 'Light';
  }

  function toggleTheme() {
    applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
  }

  const urlTheme = urlParams.get('theme');
  if (urlTheme === 'light' || urlTheme === 'dark') {
    applyTheme(urlTheme);
  } else {
    applyTheme(currentTheme);
  }

  const taskInput = document.getElementById('task-input');
  taskInput.addEventListener('focus', () => { isEditingGoal = true; });
  taskInput.addEventListener('blur', () => { isEditingGoal = false; });

  function setStatus(msg) {
    const el = document.getElementById('status-line');
    if (!el) return;
    el.textContent = msg;
    el.style.color = 'var(--text-primary)';
    setTimeout(() => {
      el.style.color = 'var(--text-muted)';
    }, 3200);
  }

  function popActionToast(text) {
    const t = document.getElementById('action-toast');
    if (!t) return;
    t.textContent = text;
    t.classList.add('show');
    const meter = document.getElementById('diet-meter-hud');
    if (meter) {
      meter.classList.remove('pulse-sheen');
      void meter.offsetWidth;
      meter.classList.add('pulse-sheen');
    }
    const combo = document.getElementById('combo-pill');
    if (combo) {
      combo.classList.add('bump');
      setTimeout(() => combo.classList.remove('bump'), 240);
    }
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 1900);
  }

  function triggerCrossfade(elId) {
    if (isStaticMode) return;
    const el = document.getElementById(elId);
    if (!el) return;
    el.classList.add('is-transitioning');
    setTimeout(() => el.classList.remove('is-transitioning'), 150);
  }

  // Sequential 4-stage kinetic wave across the pipeline nodes
  function triggerPipelineWave() {
    if (isStaticMode) return;
    ['1', '2', '3', '4'].forEach((id, idx) => {
      setTimeout(() => {
        const node = document.getElementById('pipe-node-' + id);
        if (!node) return;
        node.classList.remove('wave-hit');
        void node.offsetWidth;
        node.classList.add('wave-hit');
      }, idx * 75);
    });
  }

  // Smooth layout-projection glider positioning for Pipeline Stepper & Filter Pills
  function positionGliders() {
    const pipeGlider = document.getElementById('pipe-glider');
    const tabIndexMap = { harvest: '1', skeleton: '2', ledger: '3', receipt: '4' };
    const activeNode = workbenchOpen ? document.getElementById('pipe-node-' + tabIndexMap[activeWorkbenchTab]) : null;
    if (pipeGlider && activeNode) {
      pipeGlider.style.width = activeNode.offsetWidth + 'px';
      pipeGlider.style.height = activeNode.offsetHeight + 'px';
      pipeGlider.style.transform = 'translate3d(' + activeNode.offsetLeft + 'px, ' + activeNode.offsetTop + 'px, 0)';
      pipeGlider.classList.add('visible');
    } else if (pipeGlider) {
      pipeGlider.classList.remove('visible');
    }

    const filterGlider = document.getElementById('filter-glider');
    const filterMap = { installed: 'filter-installed', project: 'filter-project', all: 'filter-all' };
    const activePill = document.getElementById(filterMap[agentFilter]);
    if (filterGlider && activePill) {
      filterGlider.style.width = activePill.offsetWidth + 'px';
      filterGlider.style.transform = 'translate3d(' + activePill.offsetLeft + 'px, 0, 0)';
    }
  }

  window.addEventListener('resize', positionGliders);

  // Rolling odometer animation for token & symbol counters
  function animateTelemetryNumbers(targetRaw, targetDiet, savedPct, targetSymbols) {
    const statEl = document.getElementById('stat-tokens');
    const astEl = document.getElementById('hud-ast-count');
    const pctEl = document.getElementById('hud-diet-pct');
    const fillEl = document.getElementById('hud-diet-fill');

    if (pctEl) pctEl.textContent = '-' + savedPct + '%';
    if (fillEl) {
      const insetRight = Math.max(0, 100 - Math.min(100, Math.max(10, Math.round(savedPct))));
      fillEl.style.clipPath = 'inset(0 ' + insetRight + '% 0 0)';
    }

    if (isStaticMode || (displayedRawTokens === targetRaw && displayedDietTokens === targetDiet && displayedSymbols === targetSymbols)) {
      displayedRawTokens = targetRaw;
      displayedDietTokens = targetDiet;
      displayedSymbols = targetSymbols;
      if (statEl) {
        statEl.textContent =
          targetRaw.toLocaleString() + ' -> ' + targetDiet.toLocaleString() + ' tok (-' + savedPct + '%)';
      }
      if (astEl) astEl.textContent = targetSymbols + ' AST Symbols';
      return;
    }

    const startRaw = displayedRawTokens || targetRaw;
    const startDiet = displayedDietTokens || targetDiet;
    const startSym = displayedSymbols || targetSymbols;
    const startTime = performance.now();
    const duration = 360;

    function tick(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const curRaw = Math.round(startRaw + (targetRaw - startRaw) * ease);
      const curDiet = Math.round(startDiet + (targetDiet - startDiet) * ease);
      const curSym = Math.round(startSym + (targetSymbols - startSym) * ease);
      if (statEl) {
        statEl.textContent =
          curRaw.toLocaleString() + ' -> ' + curDiet.toLocaleString() + ' tok (-' + savedPct + '%)';
      }
      if (astEl) astEl.textContent = curSym + ' AST Symbols';
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        displayedRawTokens = targetRaw;
        displayedDietTokens = targetDiet;
        displayedSymbols = targetSymbols;
      }
    }
    requestAnimationFrame(tick);
  }

  function toggleAddWorkspacePopover(e) {
    if (e) e.stopPropagation();
    const pop = document.getElementById('add-ws-popover');
    pop.classList.toggle('open');
    if (pop.classList.contains('open')) {
      setTimeout(() => document.getElementById('custom-ws-input')?.focus(), 40);
    }
  }

  function closeAddWorkspacePopover() {
    document.getElementById('add-ws-popover')?.classList.remove('open');
  }

  document.addEventListener('click', (e) => {
    const pop = document.getElementById('add-ws-popover');
    const btn = document.getElementById('btn-add-ws');
    if (pop && pop.classList.contains('open') && !pop.contains(e.target) && !btn.contains(e.target)) {
      pop.classList.remove('open');
    }
  });

  async function submitCustomWorkspace(e) {
    e.preventDefault();
    const inp = document.getElementById('custom-ws-input');
    const rawPath = (inp?.value || '').trim();
    if (!rawPath) return;
    setStatus('Opening project directory...');
    const res = await fetch('/api/add-workspace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawPath }),
    });
    const data = await res.json();
    if (data.error) {
      setStatus(data.error);
      return;
    }
    inp.value = '';
    closeAddWorkspacePopover();
    rehydratedPreview = null;
    triggerCrossfade('session-deck');
    triggerCrossfade('table-viewport');
    state = data;
    render();
    triggerPipelineWave();
    popActionToast('✓ Workspace Opened · ' + state.project);
    setStatus('Switched project to ' + state.project);
  }

  async function switchWorkspace(projectRoot) {
    showManualContinuation(null);
    closeAddWorkspacePopover();
    setStatus('Switching project context...');
    rehydratedPreview = null;
    triggerCrossfade('session-deck');
    triggerCrossfade('table-viewport');
    const res = await fetch('/api/workspace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectRoot }),
    });
    state = await res.json();
    render();
    triggerPipelineWave();
    popActionToast('✓ Project Synced · ' + state.project);
    setStatus('Switched project to ' + state.project + ' (' + state.branch + ')');
  }

  async function selectSourceSession(agentId, sessionId) {
    setStatus('Locking source session...');
    rehydratedPreview = null;
    triggerCrossfade('workbench-drawer');
    const res = await fetch('/api/source', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId, sessionId }),
    });
    state = await res.json();
    render();
    triggerPipelineWave();
    popActionToast('✓ Source Locked · ' + agentId);
    setStatus('Source baton locked to ' + agentId + (sessionId ? ' (' + sessionId + ')' : ''));
  }

  async function syncDietToDisk() {
    setStatus('Running 4-Stage Context Diet & writing .vicem/BATON.md + ledger.json...');
    triggerPipelineWave();
    const res = await fetch('/api/sync-diet', { method: 'POST' });
    state = await res.json();
    workbenchOpen = true;
    activeWorkbenchTab = 'ledger';
    render();
    popActionToast('✓ Synced .vicem/BATON.md & ' + (state.skeletonSummary?.totalSymbols || 0) + ' Symbols');
    setStatus(state.actionReceipt || 'Synced .vicem/BATON.md and .vicem/ledger.json to disk');
  }

  async function testRehydrateSymbol(filePath, symbolName) {
    setStatus('Rehydrating ' + symbolName + ' from .vicem/ledger.json...');
    const res = await fetch('/api/rehydrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePath, symbolName }),
    });
    const data = await res.json();
    if (data.ok) {
      rehydratedPreview = data;
      justRehydratedFlash = true;
      renderWorkbench();
      justRehydratedFlash = false;
      popActionToast('✓ Rehydrated · ' + symbolName);
      setStatus('Rehydrated ' + symbolName + ' from ' + filePath + ' (lossless AST body verified)');
    }
  }

  async function toggleRuleMount(relPath) {
    setStatus('Updating rule file ' + relPath + '...');
    const res = await fetch('/api/toggle-rule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ relPath }),
    });
    state = await res.json();
    render();
    popActionToast('✓ Rule Mount Updated · ' + relPath);
    setStatus('Updated rule mount for ' + relPath);
  }

  function selectWorkbenchTab(tabName) {
    if (workbenchOpen && activeWorkbenchTab === tabName) {
      workbenchOpen = false;
    } else {
      workbenchOpen = true;
      activeWorkbenchTab = tabName;
      triggerCrossfade('workbench-drawer');
    }
    render();
  }

  function toggleWorkbenchDrawer() {
    workbenchOpen = !workbenchOpen;
    render();
  }

  function closeWorkbench() {
    workbenchOpen = false;
    render();
  }

  function setAgentFilter(mode) {
    agentFilter = mode;
    document.getElementById('filter-installed').classList.toggle('active', mode === 'installed');
    document.getElementById('filter-project').classList.toggle('active', mode === 'project');
    document.getElementById('filter-all').classList.toggle('active', mode === 'all');
    render();
  }

  function previewRoute(targetName) {
    const el = document.getElementById('relay-target');
    const pill = document.getElementById('relay-route-pill');
    if (!el) return;
    if (targetName) {
      el.textContent = targetName;
      el.classList.add('locked');
      pill?.classList.add('route-active');
    } else if (!relayingTargetId) {
      el.textContent = 'Select target below';
      el.classList.remove('locked');
      pill?.classList.remove('route-active');
    }
  }

  function buildSegmentedBar(pct, isWorking, isWarn, hasBar) {
    const total = 20;
    const filled = hasBar ? Math.round((pct / 100) * total) : 0;
    let html = '<div class="seg-bar">';
    for (let i = 0; i < total; i++) {
      let cls = 'seg';
      if (i < filled) {
        cls += ' on';
        if (isWarn) cls += ' warn';
        else if (isWorking) cls += ' working';
      }
      html += '<span class="' + cls + '"></span>';
    }
    html += '</div>';
    return html;
  }

  function toggleLaunchApp() {
    if (launchMode === 'app') launchMode = 'cli';
    else if (launchMode === 'cli') launchMode = 'off';
    else launchMode = 'app';

    const btn = document.getElementById('btn-launch-toggle');
    const lbl = document.getElementById('launch-label');
    btn.classList.toggle('active-toggle', launchMode !== 'off');
    if (launchMode === 'app') {
      lbl.textContent = 'Launch: Desktop App';
      setStatus('Mode: Open Desktop GUI App (Claude.app / ChatGPT.app / IDE)');
    } else if (launchMode === 'cli') {
      lbl.textContent = 'Launch: Terminal CLI';
      setStatus('Mode: Open native terminal running CLI binary');
    } else {
      lbl.textContent = 'Launch: Off (Copy only)';
      setStatus('Mode: Copy baton + mount rule file only');
    }
  }

  async function saveCustomGoal(goal) {
    const res = await fetch('/api/goal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goal }),
    });
    state = await res.json();
    render();
    setStatus('Updated handoff goal instruction');
  }

  function renderWorkbench() {
    const drawer = document.getElementById('workbench-drawer');
    const titleEl = document.getElementById('wb-title');
    const bodyEl = document.getElementById('wb-body');
    const inspectBtn = document.getElementById('btn-inspect');

    if (!state || !workbenchOpen) {
      drawer.classList.remove('open');
      if (inspectBtn) inspectBtn.classList.remove('active-toggle');
      ['1', '2', '3', '4'].forEach((n) => document.getElementById('pipe-node-' + n)?.classList.remove('active-tab'));
      positionGliders();
      return;
    }

    drawer.classList.add('open');
    if (inspectBtn) inspectBtn.classList.add('active-toggle');

    const tabIndexMap = { harvest: '1', skeleton: '2', ledger: '3', receipt: '4' };
    ['1', '2', '3', '4'].forEach((n) => {
      document.getElementById('pipe-node-' + n)?.classList.toggle('active-tab', tabIndexMap[activeWorkbenchTab] === n);
    });
    positionGliders();

    const sk = state.skeletonSummary || { files: [], totalSymbols: 0 };
    const selectedSess = (state.projectSessions || []).find((s) => s.isSelected) || (state.projectSessions || [])[0];

    if (activeWorkbenchTab === 'harvest') {
      titleEl.textContent = 'Stage 1 · Harvested Session Timeline & Active Git Tree (' + state.project + ')';
      const prompts = (selectedSess?.prompts || []).slice().reverse();
      const promptsHtml = prompts.length
        ? prompts.map((p, idx) => '<div class="prompt-list-item"><strong>#' + (prompts.length - idx) + '</strong> ' + escapeHtml(p) + '</div>').join('')
        : '<div class="prompt-list-item">No user prompts recorded in this session yet.</div>';

      const filesHtml = (state.modifiedFiles || []).length
        ? state.modifiedFiles.map((f) => '<div class="prompt-list-item">' + escapeHtml(f) + '</div>').join('')
        : '<div class="prompt-list-item">Working tree clean (using recent project files).</div>';

      bodyEl.innerHTML =
        '<div class="wb-grid-2">' +
          '<div class="wb-box">' +
            '<div class="wb-box-title">Recent Prompts from Source (' + escapeHtml(selectedSess?.agentName || state.workingAgentId) + ' · ' + escapeHtml(selectedSess?.sourceFile || '') + ')</div>' +
            promptsHtml +
          '</div>' +
          '<div class="wb-box">' +
            '<div class="wb-box-title">Tracked / Modified Files Included in Baton (' + (state.modifiedFiles || []).length + ')</div>' +
            filesHtml +
          '</div>' +
        '</div>';
    } else if (activeWorkbenchTab === 'skeleton') {
      titleEl.textContent =
        'Stage 2 · Live AST Code Skeletonizer & Lossless Symbol Rehydration (' +
        sk.totalSymbols +
        ' functions indexed)';

      const allSymbols = [];
      for (const f of sk.files || []) {
        for (const sym of f.symbols || []) {
          allSymbols.push({ ...sym, savedPct: f.savedPct });
        }
      }

      const symRowsHtml = allSymbols.length
        ? allSymbols
            .slice(0, 16)
            .map(
              (s) =>
                '<div class="symbol-row' +
                (rehydratedPreview && rehydratedPreview.symbolName === s.symbolName ? ' active-sym' : '') +
                '" onclick="testRehydrateSymbol(\\'' +
                escapeJsAttr(s.filePath) +
                '\\', \\'' +
                escapeJsAttr(s.symbolName) +
                '\\')">' +
                '<span><strong>' +
                escapeHtml(s.symbolName) +
                '</strong> <span style="color:var(--text-muted)">(' +
                escapeHtml(s.filePath) +
                ':L' +
                s.startLine +
                '-' +
                s.endLine +
                ' · ' +
                s.tokens +
                ' tok)</span></span>' +
                '<button class="rehydrate-btn">Rehydrate</button>' +
                '</div>'
            )
            .join('')
        : '<div class="prompt-list-item">No multi-line functions detected to skeletonize in active files.</div>';

      const rightBoxTitle = rehydratedPreview
        ? 'Rehydrated Symbol: ' + escapeHtml(rehydratedPreview.symbolName) + ' (' + escapeHtml(rehydratedPreview.filePath) + ')'
        : 'Skeletonized File Preview (' + escapeHtml(sk.files[0]?.filePath || 'Active Code') + ' · -' + (sk.codeSavedPct || 0) + '% tokens)';
      const rightBoxCode = rehydratedPreview
        ? rehydratedPreview.rehydratedCode
        : sk.files[0]?.skeletonPreview || '// Select any function on the left to test lossless MCP vicem_rehydrate';

      bodyEl.innerHTML =
        '<div class="wb-grid-2">' +
          '<div class="wb-box">' +
            '<div class="wb-box-title">Indexed AST Symbols in .vicem/ledger.json (Click to Rehydrate)</div>' +
            symRowsHtml +
          '</div>' +
          '<div class="wb-box' + (justRehydratedFlash ? ' rehydrate-flash' : '') + '">' +
            '<div class="wb-box-title">' + rightBoxTitle + '</div>' +
            '<pre class="code-preview-pre">' + escapeHtml(rightBoxCode) + '</pre>' +
          '</div>' +
        '</div>';
    } else if (activeWorkbenchTab === 'ledger') {
      titleEl.textContent =
        'Stage 3 · Disk Sync Status (.vicem/BATON.md & .vicem/ledger.json) + Rule File Mounts';
      const rulesHtml = (state.ruleMountStatus || [])
        .map(
          (r) =>
            '<button class="rule-chip' +
            (r.mounted ? ' mounted' : '') +
            '" onclick="toggleRuleMount(\\'' +
            escapeJsAttr(r.rel) +
            '\\')">' +
            '<span>' +
            (r.mounted ? '● Mounted:' : '○ Mount:') +
            '</span>' +
            '<strong>' +
            escapeHtml(r.rel) +
            '</strong>' +
            '</button>'
        )
        .join('');

      const diskInfo =
        'BATON.md on disk: ' +
        (sk.batonOnDisk ? sk.batonDiskBytes.toLocaleString() + ' bytes (' + sk.batonDiskAgo + ')' : 'Not written yet (Click Sync Diet)') +
        ' | ledger.json on disk: ' +
        (sk.ledgerOnDisk ? sk.ledgerDiskBytes.toLocaleString() + ' bytes (' + sk.diskSymbolsCount + ' symbols)' : 'Not written yet');

      bodyEl.innerHTML =
        '<div class="wb-grid-2">' +
          '<div class="wb-box">' +
            '<div class="wb-box-title">' + escapeHtml(diskInfo) + '</div>' +
            '<div class="wb-box-title" style="margin-top:6px">1-Click Agent Rule Mounts in ' + escapeHtml(state.shortProject) + '</div>' +
            '<div class="rule-chip-list">' + rulesHtml + '</div>' +
          '</div>' +
          '<div class="wb-box">' +
            '<div class="wb-box-title">Live .vicem/BATON.md Payload Preview (' + state.stats.dietTokens.toLocaleString() + ' tokens)</div>' +
            '<pre class="code-preview-pre">' + escapeHtml(state.batonMarkdown || '') + '</pre>' +
          '</div>' +
        '</div>';
    } else if (activeWorkbenchTab === 'receipt') {
      const r = state.lastHandoffReceipt;
      titleEl.textContent = r
        ? 'Stage 4 · Verified 5-Step Handoff Receipt (' + r.timestamp + ' · ' + r.sourceAgent + ' -> ' + r.targetId + ')'
        : 'Stage 4 · 5-Step Handoff Verification Pipeline (Ready to Relay)';
      const steps = r
        ? r.steps
        : [
            { ok: true, title: '1. Harvest Session & Git State', detail: 'Ready to extract ' + (selectedSess?.prompts?.length || 0) + ' prompts from ' + state.workingAgentId },
            { ok: true, title: '2. Skeletonize AST & 4-Stage Diet', detail: state.stats.rawTokens.toLocaleString() + ' -> ' + state.stats.dietTokens.toLocaleString() + ' tok (-' + state.stats.savedPct + '%)' },
            { ok: sk.batonOnDisk, title: '3. Persist .vicem/BATON.md & ledger.json', detail: sk.batonOnDisk ? 'Synced on disk (' + sk.batonDiskBytes + ' bytes)' : 'Will write on handoff or Sync Diet' },
            { ok: (state.mountedFiles || []).length > 0, title: '4. Mount Target Rules & Clipboard', detail: (state.mountedFiles || []).length > 0 ? 'Mounted: ' + state.mountedFiles.join(', ') : 'Mounts target agent rule file + clipboard' },
            { ok: true, title: '5. Launch Target Agent', detail: 'Click Hand off -> on any row below (' + launchMode.toUpperCase() + ' mode)' },
          ];
      bodyEl.innerHTML =
        '<div class="wb-box">' +
        steps
          .map(
            (s) =>
              '<div class="prompt-list-item" style="display:flex;justify-content:space-between;gap:12px">' +
              '<span><strong style="color:' + (s.ok ? 'var(--accent)' : 'var(--warn)') + '">' + (s.ok ? '[OK]' : '[WAIT]') + '</strong> ' + escapeHtml(s.title) + '</span>' +
              '<span style="color:var(--text-muted)">' + escapeHtml(s.detail) + '</span>' +
              '</div>'
          )
          .join('') +
        '</div>';
    }
  }

  function render() {
    if (!state) return;

    // 1. Project Tabs + Discovered Workspaces List in Popover
    const tabsEl = document.getElementById('ws-tabs');
    tabsEl.innerHTML = '';
    for (const ws of (state.workspaces || []).slice(0, 5)) {
      const btn = document.createElement('button');
      const isCurrent = ws.path === state.projectRoot;
      btn.className = 'ws-tab' + (isCurrent ? ' active' : '');
      btn.title = ws.shortPath + ' (' + (ws.branch || 'main') + ')';
      btn.onclick = () => switchWorkspace(ws.path);
      btn.innerHTML =
        '<span class="ws-sync-dot' + (ws.hasBaton ? ' synced' : '') + '"></span>' +
        '<span>' + escapeHtml(ws.name) + '</span>' +
        '<span class="ws-branch-mini">' + escapeHtml(ws.branch || 'main') + '</span>';
      tabsEl.appendChild(btn);
    }

    const popList = document.getElementById('ws-pop-list');
    if (popList) {
      popList.innerHTML = (state.workspaces || [])
        .map(
          (ws) =>
            '<button class="ws-pop-item" onclick="switchWorkspace(\\'' +
            escapeJsAttr(ws.path) +
            '\\')">' +
            '<span><strong>' +
            escapeHtml(ws.name) +
            '</strong> <span style="color:var(--text-muted)">(' +
            escapeHtml(ws.shortPath) +
            ')</span></span>' +
            '<span style="color:var(--accent)">' +
            escapeHtml(ws.branch || 'main') +
            (ws.hasBaton ? ' · Synced' : '') +
            '</span>' +
            '</button>'
        )
        .join('');
    }

    // 2. Kinetic Rolling Token & AST Telemetry
    const sk = state.skeletonSummary || { totalSymbols: 0, batonOnDisk: false };
    animateTelemetryNumbers(
      state.stats.rawTokens,
      state.stats.dietTokens,
      state.stats.savedPct,
      sk.totalSymbols || 0
    );

    // 3. Project Sessions Strip (Explicit Source Selector with Staggered Cascade)
    document.getElementById('active-project-pill').textContent =
      state.shortProject + ' (' + state.branch + ')';
    document.getElementById('mounted-status').textContent =
      state.mountedFiles.length > 0
        ? 'Mounted: ' + state.mountedFiles.join(', ')
        : 'Clean tree (no rules mounted)';

    const sCardsEl = document.getElementById('session-cards');
    sCardsEl.innerHTML = (state.projectSessions || [])
      .map(
        (s, idx) =>
          '<button class="session-card' +
          (s.isSelected ? ' selected' : '') +
          '" style="--idx:' + idx + '" onclick="selectSourceSession(\\'' +
          escapeJsAttr(s.agentId) +
          '\\', \\'' +
          escapeJsAttr(s.id) +
          '\\')">' +
          '<div class="sc-top">' +
          '<span class="sc-agent">' +
          (s.isSelected ? '<span class="sc-source-tag">SOURCE</span>' : '') +
          escapeHtml(s.agentName) +
          '</span>' +
          '<span class="sc-ago">' +
          escapeHtml(s.ago) +
          ' · ' +
          ((s.prompts?.length || 0) === 1 ? '1 prompt' : (s.prompts?.length || 0) + ' prompts') +
          '</span>' +
          '</div>' +
          '<div class="sc-title">' +
          escapeHtml(s.title) +
          '</div>' +
          '</button>'
      )
      .join('');

    const workingNode = state.nodes.find((n) => n.isSource) || state.nodes[0];
    document.getElementById('relay-source').textContent = workingNode ? workingNode.name : state.workingAgentId;
    if (!isEditingGoal) {
      taskInput.value = state.taskTitle;
    }

    // 4. Live 4-Node Pipeline Stepper Summary
    const selectedSess = (state.projectSessions || []).find((s) => s.isSelected) || (state.projectSessions || [])[0];
    document.getElementById('pipe-badge-1').textContent = (selectedSess?.prompts?.length || 0) + ' prompts';
    document.getElementById('pipe-sub-1').textContent =
      (selectedSess?.agentName || 'Session') + ' · ' + (state.modifiedFiles?.length || 0) + ' tracked files';

    document.getElementById('pipe-badge-2').textContent = sk.totalSymbols + ' symbols';
    document.getElementById('pipe-sub-2').textContent =
      state.stats.rawTokens.toLocaleString() + ' -> ' + state.stats.dietTokens.toLocaleString() + ' tok (-' + state.stats.savedPct + '%)';

    const b3 = document.getElementById('pipe-badge-3');
    b3.textContent = sk.batonOnDisk ? 'Disk Synced' : 'In-Memory';
    b3.className = 'pipe-badge ' + (sk.batonOnDisk ? 'ok' : 'warn');
    document.getElementById('pipe-sub-3').textContent = sk.batonOnDisk
      ? 'BATON.md (' + sk.batonDiskBytes + 'B) · ' + (state.mountedFiles.length || 0) + ' mounted'
      : 'Click Sync Diet (R) to write to disk';

    const b4 = document.getElementById('pipe-badge-4');
    if (state.lastHandoffReceipt) {
      b4.textContent = 'Verified';
      b4.className = 'pipe-badge ok';
      document.getElementById('pipe-sub-4').textContent =
        state.lastHandoffReceipt.sourceAgent + ' -> ' + state.lastHandoffReceipt.targetId + ' (' + state.lastHandoffReceipt.timestamp + ')';
    } else {
      b4.textContent = 'Ready';
      b4.className = 'pipe-badge';
      document.getElementById('pipe-sub-4').textContent = 'Route: ' + (workingNode?.name || 'Source') + ' -> Target';
    }

    renderWorkbench();

    const targetSelect = document.getElementById('simple-target');
    const previousTarget = targetSelect.value;
    targetSelect.innerHTML = state.nodes.filter(n => !n.isSource).map(n => '<option value="' + escapeHtml(n.id) + '">' + escapeHtml(n.name) + (n.installed ? '' : ' · setup may be required') + '</option>').join('');
    if (Array.from(targetSelect.options).some(o => o.value === previousTarget)) targetSelect.value = previousTarget;
    document.getElementById('simple-start').disabled = Boolean(relayingTargetId) || !targetSelect.value;
    // 5. Agent Process Rows (Scoped to Project + Explicit Set Source / Hand Off)
    const tbody = document.getElementById('agent-rows');
    const visibleNodes = state.nodes.filter((n) => {
      if (agentFilter === 'project') return n.inProject || n.isSource;
      if (agentFilter === 'all') return true;
      return n.primary || n.installed || n.inProject;
    });

    const inProjCount = state.nodes.filter((n) => n.inProject).length;
    document.getElementById('filter-project').textContent = 'In This Project (' + inProjCount + ')';
    document.getElementById('table-scope-hint').textContent =
      inProjCount + ' agents have session history in ' + state.project + ' (' + state.branch + ')';

    tbody.innerHTML = visibleNodes
      .map((node) => {
        const isSource = Boolean(node.isSource);
        const hasBar = Boolean(node.quota?.hasBar);
        const pct = node.quota?.remainPct ?? 100;
        const isWarn = hasBar && pct < 55;
        const isRelayingThis = relayingTargetId === node.id;

        const actionHtml = isSource
          ? '<span class="holding-pill">● SOURCE BATON</span>'
          : isRelayingThis
          ? '<button class="handoff-btn"><span>Relaying...</span></button>'
          : '<div class="act-group">' +
              '<button class="set-src-btn" onclick="selectSourceSession(\\'' +
              escapeJsAttr(node.id) +
              '\\', ' +
              (node.projectSessionId ? '\\'' + escapeJsAttr(node.projectSessionId) + '\\'' : 'null') +
              ')" title="Use this agent as the Baton Source">Set Source</button>' +
              '<button class="handoff-btn" onmouseenter="previewRoute(\\'' +
              escapeJsAttr(node.name) +
              '\\')" onmouseleave="previewRoute(null)" onclick="previewHandoff(\\'' +
              escapeJsAttr(node.id) +
              '\\', \\'' +
              escapeJsAttr(node.name) +
              '\\')"><span>Hand off</span><span>-&gt;</span></button>' +
            '</div>';

        const subLine = node.inProject
          ? (node.lastPrompt ? 'Session: "' + node.lastPrompt + '"' : 'Active in ' + state.shortProject)
          : 'Global: ' + node.globalWorkspace;

        return (
          '<tr class="' + (isSource ? 'is-working' : '') + '" data-agent-id="' + escapeHtml(node.id) + '">' +
            '<td>' +
              '<div class="agent-cell">' +
                '<div class="agent-info">' +
                  '<div class="agent-title-row">' +
                    '<span class="agent-name">' + escapeHtml(node.name) + '</span>' +
                    (node.inProject ? '<span class="in-proj-badge">IN PROJECT</span>' : '') +
                    (node.model ? '<span class="model-badge">' + escapeHtml(node.model) + '</span>' : '') +
                  '</div>' +
                  '<span class="agent-path">' + escapeHtml(subLine) + '</span>' +
                '</div>' +
              '</div>' +
            '</td>' +
            '<td class="td-state">' +
              '<span class="state-badge">' +
                '<span class="state-sq ' + escapeHtml(node.status) + '"></span>' +
                '<span>' + (isSource ? 'Source' : node.inProject ? 'Ready' : node.status) + '</span>' +
              '</span>' +
            '</td>' +
            '<td>' +
              '<div class="quota-cell">' +
                '<div class="quota-meta">' +
                  '<span class="quota-val' + (hasBar ? '' : ' subtle') + '">' + escapeHtml(node.quota?.label || 'Ready') + '</span>' +
                  '<span class="quota-sub">' + escapeHtml(node.quota?.detail || '') + '</span>' +
                '</div>' +
                buildSegmentedBar(pct, isSource, isWarn, hasBar) +
              '</div>' +
            '</td>' +
            '<td class="seen-cell">' + escapeHtml(node.lastSeen) + '</td>' +
            '<td>' + actionHtml + '</td>' +
          '</tr>'
        );
      })
      .join('');

    requestAnimationFrame(positionGliders);
  }

  async function showHandoffHistory() {
    const output = document.getElementById('handoff-history');
    try {
      const res = await fetch('/api/history'); const records = await res.json();
      if (!res.ok || !Array.isArray(records)) throw new Error(records.error || 'History unavailable');
      output.textContent = records.length ? records.slice().reverse().map(r => r.timestamp + ' · ' + r.status + ' · ' + r.id + ' · reception unconfirmed').join('\\n') : 'No recorded handoffs';
    } catch (error) { output.textContent = error.message; }
  }
  async function removeHandoffRules() {
    try {
      const res = await fetch('/api/unmount', { method: 'POST' }); const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Could not remove instructions');
      state = result; render(); setStatus('Temporary handoff instructions removed; project work preserved');
    } catch (error) { setStatus(error.message); }
  }
  function showManualContinuation(guide) {
    const panel = document.getElementById('manual-continuation');
    panel.hidden = !guide;
    if (!guide) return;
    document.getElementById('manual-instructions').textContent = guide.instructions;
    document.getElementById('manual-shell').textContent = guide.shell;
    document.getElementById('manual-command').value = guide.command;
    document.getElementById('manual-prompt').value = guide.prompt;
    document.getElementById('manual-location').textContent = 'Saved handoff: ' + guide.batonPath + ' · Reception unconfirmed';
  }
  function toggleTechnicalDetails() {
    const isSimpleNow = document.documentElement.classList.toggle('simple-view');
    const adv = document.getElementById('advanced-section');
    if (adv) {
      adv.open = !isSimpleNow;
      if (!isSimpleNow) adv.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }
  async function copyManualField(id, label) {
    const field = document.getElementById(id);
    try { await navigator.clipboard.writeText(field.value); document.getElementById('manual-copy-status').textContent = 'Copied ' + (label || 'text') + '.'; }
    catch { field.focus(); field.select(); document.getElementById('manual-copy-status').textContent = 'Select and copy the text using your keyboard.'; }
  }
  function startSimpleHandoff() {
    const id = document.getElementById('simple-target').value;
    const node = state.nodes.find(n => n.id === id);
    if (node) previewHandoff(id, node.name);
  }
  async function undoById() {
    const id = document.getElementById('undo-id').value.trim();
    try {
      const res = await fetch('/api/undo', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({id}) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      document.getElementById('simple-result').textContent = 'Handoff instructions restored. Your source code was not changed.';
      const refreshed = await fetch('/api/state');
      if (refreshed.ok) { state = await refreshed.json(); workbenchOpen = false; render(); }
    } catch (error) { document.getElementById('simple-result').textContent = error.message; }
  }
  let reviewedTarget = null;
  async function previewHandoff(targetId, targetName) {
    const dialog = document.getElementById('handoff-review');
    document.getElementById('handoff-review-title').textContent = 'Review handoff to ' + targetName;
    document.getElementById('handoff-review-text').textContent = 'Preparing preview…';
    document.getElementById('handoff-review-summary').textContent = 'Preparing preview…';
    document.getElementById('handoff-confirm').disabled = true;
    reviewedTarget = null;
    dialog.showModal();
    try {
      const res = await fetch('/api/handoff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetId, launchMode, preview: true, budgetTokens: Number(document.getElementById('handoff-budget').value) }) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Preview failed');
      document.getElementById('handoff-review-text').textContent = result.markdown;
      document.getElementById('handoff-review-summary').textContent = 'Goal\\n' + result.goal + '\\n\\nNext steps\\n' + (result.next || []).join('\\n') + '\\n\\nThis saves handoff files, adds temporary instructions, copies the handoff, and uses your selected launch mode.';
      reviewedTarget = { targetId, targetName, previewToken: result.previewToken };
      document.getElementById('handoff-confirm').disabled = false;
    } catch (error) { document.getElementById('handoff-review-summary').textContent = error.message; document.getElementById('handoff-review-text').textContent = error.message; }
  }
  function confirmHandoff() {
    if (!reviewedTarget) return;
    document.getElementById('handoff-review').close();
    handOffTo(reviewedTarget.targetId, reviewedTarget.targetName, reviewedTarget.previewToken);
  }
  async function handOffTo(targetId, targetName, previewToken) {
    relayingTargetId = targetId;
    previewRoute(targetName);
    triggerPipelineWave();
    render();
    setStatus('Preparing handoff to ' + targetName + '...');
    document.getElementById('simple-result').textContent = 'Delivering to ' + targetName + '…';
    try {
      const res = await fetch('/api/handoff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId, launchMode, previewToken, budgetTokens: Number(document.getElementById('handoff-budget').value) }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Handoff failed');
      state = result;
      workbenchOpen = true;
      activeWorkbenchTab = 'receipt';
    } catch (error) {
      document.getElementById('simple-result').textContent = 'Could not finish: ' + error.message + '. Review the source and target, then retry.';
      setStatus(error.message + ' — review source and target, then retry');
      popActionToast('Handoff failed');
      return;
    } finally {
      relayingTargetId = null;
      render();
    }
    render();
    popActionToast((state.handoffStatus === 'partial' ? 'Partial delivery: ' : 'Delivered; reception unconfirmed: ') + targetName);
    setStatus(state.actionReceipt || 'Delivery attempted');
    document.getElementById('simple-result').textContent = (state.handoffStatus === 'partial' ? 'Automatic delivery could not complete. Your handoff files are saved. Use the manual steps below.' : 'Handoff files and instructions are ready. Check the destination conversation to confirm they were read.') + '\\nHandoff ID: ' + state.handoffId;
    document.getElementById('undo-id').value = state.handoffId || '';
    showManualContinuation(state.manualContinuation);
  }

  async function triggerBack() {
    if (!state || !state.lastHandedOffFrom) {
      setStatus('No previous agent in session history');
      return;
    }
    const prev = state.nodes.find((n) => n.id === state.lastHandedOffFrom);
    await handOffTo(state.lastHandedOffFrom, prev ? prev.name : state.lastHandedOffFrom);
  }

  async function copyBaton() {
    const res = await fetch('/api/clip', { method: 'POST' });
    state = await res.json();
    render();
    popActionToast('✓ Copied .vicem/BATON.md');
    setStatus('Copied .vicem/BATON.md to system clipboard');
  }

  // Keyboard shortcuts (Emil Kowalski rule: zero animation on high-frequency keyboard actions)
  window.addEventListener('keydown', (e) => {
    if (isEditingGoal || e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'r') syncDietToDisk();
    else if (k === 'z') triggerBack();
    else if (k === 'c') copyBaton();
    else if (k === 'i') toggleWorkbenchDrawer();
    else if (k === 'a') setAgentFilter(agentFilter === 'all' ? 'installed' : 'all');
    else if (k === 't') toggleTheme();
    else if (k === '1') selectWorkbenchTab('harvest');
    else if (k === '2') selectWorkbenchTab('skeleton');
    else if (k === '3') selectWorkbenchTab('ledger');
    else if (k === '4') selectWorkbenchTab('receipt');
  });

  async function load(initialData) {
    try {
      const nextState = initialData || await (await fetch('/api/state')).json();
      if (nextState.guiVersion && nextState.guiVersion !== CLIENT_GUI_VERSION) {
        window.location.reload();
        return;
      }
      state = nextState;
      render();
    } catch {}
  }

  load(window.__INITIAL_STATE__ || null);
  if (!isStaticMode) setInterval(() => load(null), 3500);
</script>
</body>
</html>`;
