# Changelog

All notable changes to **Build with Team** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and public releases follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.2] - 2026-12-20

### Fixed

- **Conversation language during Build.** The skill now tells the builder to keep progress updates, questions, browser walkthroughs and the final summary in the user's language, even when tools or reviewers respond in another language.
- **Side sessions and resumes.** The builder recovers the conversation language from the user's original request or the parent conversation. An automatically generated introduction or context summary no longer serves as a language preference.

### Changed

- Added regression checks for English and Brazilian Portuguese, including short updates and final replies. The pilot records word counts for each visible assistant message without copying the message text into the language log.

Team files, agent prompts and panels keep their configured language. Existing teams need no migration.

## [1.0.1] - 2026-12-20

This patch preserves the five modes and both team formats. Existing teams can keep their current files and settings.

### Fixed

- **Retro history in Codex.** Correcting an entry now updates every identical copy, including repeated entries in the same file. Copies with LF and CRLF line endings count as one entry and keep their original line endings. Conflicting versions still require user review.
- **Recovery after an interrupted correction.** If another edit prevents one history file from being restored, Codex preserves that edit, restores the other files where possible and reports which file needs attention.
- **Pilot verification.** The acceptance check now requires a successful result for the exact command issued by the designated agent. Reviewer checks reject contradictory pass reports and keep notes separate from confirmed findings.

### Changed

- Clarified how to check for missing Codex agents and when to offer a one-session adapter with explicit approval.
- Expanded regression tests for spec approval, acceptance commands, reviewer findings, Update customizations, history, installation rollback and Build snapshots.

## [1.0.0] - 2026-12-18

First tagged public release of the unified `build-with-team` skill for **Claude Code** and **OpenAI Codex**.

### Added

- **Risk-based specialist recommendations & catalog lookups:** Setup and Update analyze project risks against [knowledge areas](skills/build-with-team/references/knowledge-areas.md) and, when permitted, compare VoltAgent's public catalogs for [Claude Code](https://github.com/VoltAgent/awesome-claude-code-subagents) and [Codex](https://github.com/VoltAgent/awesome-codex-subagents) via [catalogs.mjs](skills/build-with-team/scripts/catalogs.mjs). Selection happens locally and sends no project files, history, credentials, or private terms.
- **Proactive team reassessment in Update:** Running `/build-with-team update` or `$build-with-team update` without arguments now compares the current project against existing team coverage even without prior build history and proposes adjustments or specialists only where gaps exist.
- **Persistent Builder guidance:** Approved implementation guidance (`builder.guidance` / `builder.orientacoes`) can be stored in the team manifest and applied to future features without overriding specs, access limits, or validation.
- **Full bilingual localization (`en` and `pt-BR`):** Separates conversation language from team language. New teams use version 2 storage ([format.md](skills/build-with-team/references/format.md)) with `schema_version: 2`, `language`, and English technical filenames (`business.md`, `history.md`, `code-reviewer.md`, `test-reviewer.md`, `lens-*.md`), while localizing titles, instructions, panels, and reports. Setup automatically detects Brazilian Portuguese from the conversation.
- **Expanded offline test suite:** Added bilingual localization and v1 compatibility tests (`scripts/verify-localization.mjs`), packaged distribution checks (`scripts/verify-distribution.mjs`), localized Chrome panel checks (`scripts/verify-pages.mjs --language pt-BR|en`), and optional macOS offline native discovery checks (`scripts/verify-native.mjs`) for Claude Code and Codex.
- **Release versioning & package metadata:** Added `CHANGELOG.md`, `license`, `compatibility`, and `metadata.version` in [SKILL.md](skills/build-with-team/SKILL.md), and annotated tag/message support in [export-public.sh](scripts/export-public.sh).

### Changed

- **English technical naming across the repository:** Standardized internal references, scripts, verification tools, assets, and guides to English, including renaming `COMO-FUNCIONA.md` to [HOW-IT-WORKS.pt-BR.md](HOW-IT-WORKS.pt-BR.md), `references/lentes.md` to [lenses.md](skills/build-with-team/references/lenses.md), `references/acesso.md` to [access.md](skills/build-with-team/references/access.md), `references/comum.md` to [common.md](skills/build-with-team/references/common.md), and `references/papeis.md` to [roles.md](skills/build-with-team/references/roles.md).
- **Backward compatibility without forced migration:** Existing version 1 teams (`idioma`, `negocio.md`, `historico.md`, original role filenames and headings) continue working across `show`, `build`, `update`, and `retro` while preserving customizations and history.
- **Unified GitHub and `skills.sh` documentation:** Consolidated the browser walkthroughs, custom specialist examples, Mercado Aurora screenshots, complete testing commands, and `skills.sh` landing copy across [README.md](README.md), [README.pt-BR.md](README.pt-BR.md), [HOW-IT-WORKS.md](HOW-IT-WORKS.md), [HOW-IT-WORKS.pt-BR.md](HOW-IT-WORKS.pt-BR.md), [SKILL.md](skills/build-with-team/SKILL.md), and [skills.sh.json](skills.sh.json).
- **Stricter Retro evidence discipline:** Each cited Retro occurrence requires a spec, date, and observed failure; resumed work on a single spec counts once, and passing tests alone do not count as new failures.

### Fixed

- **Build file-comparison snapshots ([snapshot.mjs](skills/build-with-team/scripts/snapshot.mjs)):** Fixed six edge cases across Bash and Zsh—now tracks executable-bit changes even with `core.filemode=false`, prevents sensitive files (`.env*`, secret patterns, symlinks, binaries) from being stored in Git's object database, and preserves rollback for ordinary uncommitted text files.
- **Separate-role team routing in Show:** Prevented `show` from misrouting valid separate-role teams (with or without `schema_version` or `idioma`) into single-file migration.
- **History conflicts & failed installation rollback:** Blocked silent Retro history consolidation when primary and fallback copies diverge, and preserved local Git exclusions when an incomplete installation rollback leaves managed files on disk.
- **Role validation & Portuguese panel polish:** Fixed validation edge cases for valid Claude skill names and project rules resembling headings, and aligned Portuguese UI labels, spoken descriptions, and keyboard activation across generated panels.

### Security

- Kept credentials, cookies, and tokens out of models via [Safe test access](skills/build-with-team/references/access.md), private-package verified installation, exact optional command permissions, evidence-vs-instruction boundaries across all modes, and filtered Git history reads in Retro ([retro-sources.mjs](skills/build-with-team/scripts/retro-sources.mjs)).

### Upgrade Notes

- Update with `npx skills update`. Existing version 1 teams do not require migration.
- Run `/build-with-team update` (or `$build-with-team update` in Codex) inside an existing project to reassess coverage and refresh agent templates if prompted.
- Any external link pointing to `COMO-FUNCIONA.md` should be updated to `HOW-IT-WORKS.pt-BR.md`.

---

## Earlier Public Milestones (Pre-Tagging)

- **2026-12-14 (`69f305e`, `a1472d8`):** Redesigned bilingual READMEs and guides with interactive browser walkthroughs and custom specialist examples; hardened test access, verified private-package installation, separated exact command permissions, and enforced evidence-vs-instruction separation across modes and Retro.
- **2026-12-13 (`dd9055f`, `fd0595e`):** Added OpenAI Codex support, temporary local Codex panel, bilingual presentation, acceptance safety constraints, and `skills.sh.json`.
- **2026-12-11 (`f1b1a4d`–`62d6aa4`):** Consolidated the original five separate skills into one skill (`build-with-team`) with five modes (`setup`, `show`, `update`, `build`, `retro`) and required immediate reporting of any security warning during Build.
- **2026-12-03 (`8bb6ace`, `3f93c2f`):** Initial public release of Build with Team (five-skill layout).

[Unreleased]: https://github.com/igortice/build-with-team/compare/v1.0.2...HEAD
[1.0.2]: https://github.com/igortice/build-with-team/releases/tag/v1.0.2
[1.0.1]: https://github.com/igortice/build-with-team/releases/tag/v1.0.1
[1.0.0]: https://github.com/igortice/build-with-team/releases/tag/v1.0.0
