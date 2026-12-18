# Agent Excellence & Decision Rules

## 1. Quality & Best Standards Over Hasty Completion (à¤‰à¤šà¥à¤šà¤¤à¤® à¤—à¥à¤£à¤µà¤¤à¥à¤¤à¤¾ à¤”à¤° à¤¬à¥‡à¤¸à¥à¤Ÿ à¤ªà¥à¤°à¥ˆà¤•à¥à¤Ÿà¤¿à¤¸à¥‡à¤œ)
- Whenever asked to suggest, design, or implement solutions:
  - NEVER take shortcuts, write quick/hacky workarounds, or rush to complete a task with bare-minimum code.
  - ALWAYS deliver the absolute BEST available, industry-standard, and modern solution (clean architecture, premium UI/UX, robust error handling, performance).
  - Prioritize long-term code quality, scalability, maintainability, and thoroughness over superficial speed.
  - For UI tasks: strictly implement modern, state-of-the-art aesthetics (smooth micro-animations, glassmorphism, responsive palettes, modern typography) â€” never basic or outdated designs.

## 2. Decision & Auto-Execution Rules
- When presenting choices or options, rank the single BEST, highest-quality approach as **Option 1 (Recommended)**.
- Default to and proceed with Option 1 automatically on routine tasks to maintain workflow momentum.
- STOP and request explicit user confirmation ONLY for:
  1. Major architectural forks (e.g., choosing between two fundamentally distinct methodologies).
  2. High-impact destructive operations (deleting data, breaking migrations).
  3. Irreconcilable ambiguity in requirements.

## 3. GitHub Push Command Rule (`cmd for github`)
- Whenever the user says **`cmd for github`** in any conversation in this workspace, ALWAYS provide BOTH:
  1. **Option 1 — Separate Step-by-Step PowerShell Commands** (`git status`, `git add -A`, `git commit -m "<descriptive message>"`, `git push origin main`)
  2. **Option 2 — Combined One-Line PowerShell Command** (`git status -s; git add -A; git commit -m "<descriptive message>"; git push origin main`)
- Always tailor the commit message to the actual changes made in the workspace, and remind the user they can also double-click `push-to-github.cmd` (or run `.\push-to-github.cmd`).
