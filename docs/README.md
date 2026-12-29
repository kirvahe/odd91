# Documentation index

The English documents describe the **current version, 1.1.4**. The Russian documents under "History" are the original working notes; they are kept as they were written and are not updated.

## Current documents (English)

| Document | What it answers |
|---|---|
| [overview.md](overview.md) | What the plugin is, who it is for, goals and non-goals, glossary |
| [user-guide.md](user-guide.md) | How to install and use it; every Russian label translated; recipes; troubleshooting |
| [algorithm.md](algorithm.md) | The halo model, transfer curves, kernel, threshold, dither; formulas with worked numbers |
| [architecture.md](architecture.md) | Files, data flow, the apply step by step, preview and loupe, stored data formats, the diagnostic report |
| [decisions.md](decisions.md) | Why it is built this way, what was tried and rejected, open questions, what is costly to change |
| [development.md](development.md) | Setup, tests, benchmarks, release steps, UXP limits, checklist for a run in Photoshop |
| [../src/core/API.md](../src/core/API.md) | The contract of the calculation core, function by function |
| [../CHANGELOG.md](../CHANGELOG.md) | What changed in each version |
| [../AGENTS.md](../AGENTS.md) | Entry point for AI assistants: rules, traps, where to change what |

## For users, in Russian

| Document | What it is |
|---|---|
| [install-guide-ru.html](install-guide-ru.html) | Illustrated step-by-step guide; shipped inside the release archive |
| [install-ru.md](install-ru.md) | Technical version of the same guide |
| [../README.ru.md](../README.ru.md) | Project page in Russian |

## History, in Russian

Read these for the full reasoning behind a decision. [decisions.md](decisions.md) summarises them and links to the source.

| Document | Content |
|---|---|
| [Design document](superpowers/specs/2026-11-21-halation-plugin-design.md) | The original design (sections 1–12) and one appendix per change. **Sections 1–12 describe v1.0 before release; where an appendix disagrees, the appendix wins** |
| [Research: existing halation tools](research/prior-art.md) | Photoshop, Nuke, Resolve and open-source implementations, the physics, typical values |
| [Research: UXP plugins without Creative Cloud](research/best-practices.md) | Install paths, Imaging API behaviour, known Photoshop bugs |
| [Plan for v1.1.2](plans/2026-11-27-v1.1.2-plan.md), [plan for v1.1.4](plans/2026-12-02-v1.1.4-plan.md) | Diagnostics and blur units; threshold by the mean |

Appendices of the design document:

| Appendix | Topic |
|---|---|
| A, B | Changes after the research and after the design review |
| C | Implementation differences and first measurements |
| D | The halo model changed to "excess only" |
| E | The 8-bit → scene-linear mode and the choice of method |
| F | Code review of v1.0 |
| G, H | Version 1.1 and its review |
| I | Version 1.1.1, speed |
| J | Version 1.1.2, diagnostics and blur units |
| K | Version 1.1.3, panel scrolling |
| L | Version 1.1.4, threshold by the mean of the channels |

Reviews, each done by a separate AI reviewer before the release it names:

| Review | Subject |
|---|---|
| [2026-11-21](reviews/2026-11-21-fable-design-review.md) | Design |
| [2026-11-22](reviews/2026-11-22-fable-code-review.md) | Code of v1.0 |
| [2026-11-23](reviews/2026-11-23-fable-code-review-v1.1.md) | Code of v1.1.0 |
| [2026-11-26, plan](reviews/2026-11-26-fable-perf-plan-review.md) and [code](reviews/2026-11-26-fable-code-review-v1.1.1.md) | Speed, v1.1.1 |
| [2026-11-27, plan](reviews/2026-11-27-fable-plan-review-v1.1.2.md) and [code](reviews/2026-11-27-fable-code-review-v1.1.2.md) | v1.1.2 |
| [2026-11-30](reviews/2026-11-30-fable-review-v1.1.3-scroll.md) | Scrolling fix, v1.1.3 |
| [2026-12-02, plan](reviews/2026-12-02-fable-plan-review-v1.1.4.md) and [code](reviews/2026-12-02-fable-code-review-v1.1.4.md) | v1.1.4 |
