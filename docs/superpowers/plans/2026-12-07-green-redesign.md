# Green redesign implementation plan

**Goal:** Apply the user's Figma Green redesign to the existing lamp web app.
**Architecture:** Keep routes, Zustand ownership, behavior engine and USB contracts. Adapt Figma QI components into existing presentation components. Keep actual GLB rendering in the dark lamp stage.
**Tech Stack:** Next.js 16, React, TypeScript, Tailwind 4, Zustand, R3F.
**Spec:** User-supplied Figma file xD3gnmdNWgzqWr7h8m2HmC, page 220:232, read through local Figma MCP get_design_context on 2026-12-07.

## Constraints

- Preserve existing uncommitted work and current model/engine changes.
- Use Korean UI, existing route paths, draft/save semantics and accessible controls.
- QI tokens: ivory #f7f7f2, forest #142d23, deep #244b38, mist #dce6d9, sage #91ab95, char #202722, muted #5e6a62, faint #8c978f, line #e4e7e0.
- Preserve schema-supported fields and ranges; do not add fake speed/color settings or alter physical contracts.
- Download exact exported Figma assets for new iconography.

## Review focus

- Unconfigured/hydrating users must never see fabricated item or device state.
- Chat popup must keep typed text, close accessibly and preserve recommendation behavior.
- Disabled items must be excluded from summaries and home shortcuts.
- Mobile layouts must fit 320px; long names and translated status must wrap.
- Existing unsaved-navigation guard, simulation controls, authentication and USB steps must still work.

## Tasks

- [x] Add failing tests for home quick settings, chat expansion and draft preview bindings.
- [x] Update global tokens, shared controls, 248px sidebar and breadcrumb top bar from Figma 230:380.
- [x] Apply home stage/objects/chat/shortcuts composition, with actual store-backed values.
- [x] Apply setting hub, item rows/spatial summary, detail panels and saved summary with right-side stage.
- [x] Apply chat comparison layout, dark simulation stage and device split layout.
- [x] Run web suite, lint and production build. Inspect home/settings/chat/simulation at desktop and mobile widths.

No commit or deployment requested. Work is implemented directly in the current working checkout to preserve the user's ongoing changes.


## Verification results

- `pnpm test`: 471 tests passed (schema 29, engine 68, web 374). Existing jsdom navigation warning remains unchanged from the baseline.
- `pnpm --filter ./apps/web lint`: passed.
- `pnpm --filter ./apps/web build`: passed, including TypeScript checks and route generation.
- Browser: eight routes at 1440/390/320px; no horizontal overflow. Production build checked separately from the development server; no hydration errors observed in production.
- Chat dialog: real browser confirms composer focus after modal opens and continuous typing. Korean composition deferral and no submit during composition are covered by regression tests.
- Review findings fixed: Korean IME interruption and hardware/3D tilt preview pan mismatch. Brand navigation retains the dirty-draft guard.
- Physical USB hardware was not exercised; transport preview commands were verified through tests.


## 2026-12-10 production follow-up

- User authorized Vercel production deployment; published to https://departure-lamp.vercel.app (deployment departure-lamp-hv69ybnc8-oonjungs-projects.vercel.app).
- Objects card reduced to 264×268px with three items; moved to a 24px top offset. Expansion control has its own space. Verified on the public site: no overlap with the status band; no horizontal overflow at 320px.
- Each assistant sentence renders as one chat bubble, including the greeting and saved history. Decimal values and URLs remain intact.
- Responses prioritize requested changes and the save action, omit unsolicited hardware explanations, and use validated plan differences when the provider sends only tool arguments.
- Live API check: a keys-to-car-keys rename returns the actual name change and the “이 설정 적용” instruction, without changing other items.
- Production Blender GLB hash matches the local model, with 25 animation channels; the complete room is visible at /simulate, while home/settings use studio framing.
- Validation: 476 workspace tests passed (29 schema, 68 engine, 379 web), lint and TypeScript passed, Vercel production build Ready. Restored browser test data after verification.
