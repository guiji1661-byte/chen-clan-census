# 宗親普查系統（Chen Clan Census）— Design System MASTER

> Source of truth for UI/UX decisions across the Chen Clan Census app.
> Generated and verified with `ui-ux-pro-max` guidelines, preserving the existing warm heritage palette and Vanilla CSS Modules architecture in [`src/app/globals.css`](../../src/app/globals.css).

---

## 1. Visual Direction & Pattern

- **Layout Pattern**: `App Shell` (Top Navigation on desktop / Bottom Navigation on mobile + Filter & Search Bar + KPI Strip + Data Table / Card List + Detail View)
- **Style Direction**: `Minimalism & Swiss Style` adapted with a warm heritage surface (calm, trustworthy, high-legibility, elder-friendly — **no dark mode**, no flashy neon gradients, no marketing hero sections)
- **Design Dials**: Variance `3/10` (Minimal / predictable) · Density `7/10` (Structured operational view, relaxed on mobile) · Motion `2/10` (Subtle transitions, `prefers-reduced-motion` respected)
- **Styling Architecture**: Vanilla CSS Modules + CSS custom properties (`:root` in `globals.css`). Never introduce raw hex values inside components or a parallel theme system.

---

## 2. Color Tokens (WCAG AA ≥ 4.5:1 Verified)

| Role | Token | Value | Contrast Note |
|---|---|---|---|
| Primary (Brand / Primary CTA) | `--color-primary` | `#8B5E3C` | 5.58:1 on `#FFFFFF`, 5.22:1 on `#FAF7F2` |
| Primary Hover | `--color-primary-hover` | `#7A5235` | Hover state for primary buttons |
| Primary Light | `--color-primary-light` | `rgba(139, 94, 60, 0.1)` | Active/selected soft fill |
| Primary Dark | `--color-primary-dark` | `#6B4A30` | High-emphasis brown text |
| Secondary (Confirmed / Progress) | `--color-secondary` | `#2E7D6A` | 4.93:1 on `#FFFFFF` |
| Secondary Hover | `--color-secondary-hover` | `#266A5A` | Hover state for secondary buttons |
| Background | `--color-background` | `#FAF7F2` | Warm off-white page canvas |
| Surface | `--color-surface` | `#FFFFFF` | Cards, tables, modals, header |
| Surface Hover | `--color-surface-hover` | `#F5F0EB` | Table row / button hover |
| Surface Secondary | `--color-surface-secondary` | `#F0EBE5` | Table headers, neutral strips |
| Text Primary | `--color-text-primary` | `#2D2A26` | 13.36:1 on `#FAF7F2` |
| Text Secondary | `--color-text-secondary` | `#6B6560` | 5.74:1 on `#FFFFFF`, 5.38:1 on `#FAF7F2` |
| Text Muted | `--color-text-muted` | `#6E6761` | **Tuned from `#9B9590` (2.96:1 FAIL)** → 5.56:1 on `#FFFFFF`, 4.69:1 on `#F0EBE5` |
| Border | `--color-border` | `#E5DED6` | Controls, dividers |
| Border Light | `--color-border-light` | `#F0EBE5` | Subtle card/row borders |
| Success | `--color-success` | `#2E7D6A` | 4.93:1 on `#FFFFFF` |
| Warning | `--color-warning` | `#8A6200` | **Tuned from `#B8860B` (3.25:1 FAIL)** → 5.49:1 on `#FFFFFF`, 4.95:1 on tinted bg |
| Danger | `--color-danger` | `#C0392B` | 5.44:1 on `#FFFFFF` |
| Info | `--color-info` | `#2E6B8A` | 5.86:1 on `#FFFFFF` |

### Survey Status Tokens (always pair color with text label / icon)

| Status | Label | Token | Value |
|---|---|---|---|
| `PENDING` | 待普查 | `--color-status-pending` | `#5B5550` (6.12:1 on badge tint) |
| `CONFIRMED` | 已確認 | `--color-status-confirmed` | `#2E7D6A` |
| `UPDATED` | 已更新 | `--color-status-updated` | `#2E6B8A` |
| `NOT_FOUND` | 查無此人 | `--color-status-not-found` | `#C0392B` |
| `WRONG_ADDRESS` | 地址有誤 | `--color-status-wrong-address` | `#8A6200` |
| `MOVED` | 已遷移 | `--color-status-moved` | `#8B5E3C` |
| `NEW` | 新增 | `--color-status-new` | `#5948B8` (5.92:1 on badge tint) |

### Inline Editing Semantic Tokens

| Purpose | Token | Value |
|---|---|---|
| Modified Row Accent | `--color-modified` | `#B45309` |
| Modified Row Tint | `--color-modified-bg` | `rgba(180, 83, 9, 0.08)` |
| Active Cell Edit Border | `--color-edit-border` | `#9A6B00` |
| Active Cell Edit Focus | `--color-edit-focus` | `#7D5600` |
| Active Cell Edit Surface | `--color-edit-bg` | `#FFFBEB` |
| Chart Remaining Track | `--color-chart-remaining` | `#D8CFC4` |

---

## 3. Typography & 5-Level Accessibility Scale

- **Font Family**: `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans TC', 'Microsoft JhengHei', sans-serif`
- **Root Scale (`html[data-font-size]`)**: `16` (100%), `18` (112.5%), **`20` (125%, default)**, `22` (137.5%), `24` (150%)
- **Fluid Height Rule**: Never lock text-bearing containers (`header`, `nav`, cards, chips, badges) to a fixed `height`. Use `min-height` and `height: auto` so text reflows cleanly at `24px` (150%).
- **No Essential Clipping**: Do not hide addresses or names with `white-space: nowrap; text-overflow: ellipsis;` on mobile cards. Use `overflow-wrap: anywhere` and natural wrapping.
- **Tables**: Wrap every `<table>` in a container with `overflow-x: auto; max-width: 100%;` so 24px scaling never causes page-level horizontal scrolling.

---

## 4. Spacing, Radii, Shadows & Touch Targets

- **Spacing**: `--spacing-xs: 4px`, `--spacing-sm: 8px`, `--spacing-md: 16px`, `--spacing-lg: 24px`, `--spacing-xl: 32px`, `--spacing-2xl: 48px`
- **Radii**: `--radius-sm: 4px`, `--radius-md: 8px`, `--radius-lg: 12px`, `--radius-xl: 16px`, `--radius-full: 9999px`
- **Minimum Touch Target**: `48 × 48px` on primary interactive controls (buttons, links, nav items).
- **Focus Indicator**: `:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }` — never remove outlines without a high-contrast replacement.
- **Reduced Motion**: Wrap animations/transitions under `@media (prefers-reduced-motion: reduce)` and disable Recharts entry animations when reduced motion is preferred.

---

## 5. Component & Interaction Rules

1. **Icons**: Use `lucide-react` SVG icons consistently (never emojis as functional UI icons). Decorative icons carry `aria-hidden="true"`; icon-only buttons require explicit `aria-label`.
2. **Status & Dirty State (No Color Alone)**:
   - Survey statuses always render text labels (and checkmark/icon when selected).
   - `InlineEditTable` modified/new rows pair the left accent bar with a visible compact label (`已改` / `新增`).
3. **Live Feedback**:
   - `BatchSaveBar` announces pending edit count via `role="status" aria-atomic="true"`.
   - Prefer inline status notices over browser `alert()`.
4. **Dialogs & Destructive Actions**:
   - Never use native `confirm()` for destructive or irreversible operations; use `ConfirmDialog` (`role="alertdialog"`, `aria-modal="true"`, `Escape` to close, Tab focus trap, return focus to opener, explicit action labels such as「刪除宗親」/「保留」).
   - `ConflictDialog` uses the same accessible dialog contract and supports real `強制覆蓋` (sending each conflict's latest `currentVersion`).
5. **Unsaved Changes Protection**:
   - Warn via `beforeunload` when `InlineEditTable` has unsaved modifications, additions, or deletions; prompt via `ConfirmDialog` before discarding edits.
6. **Dashboard Charts (`Recharts`)**:
   - Use a **compact unified card** combining a **Top-5 + 其他縣市 Donut Chart** (showing skewed distribution clearly without tiny slivers) with a **2-column normalized progress grid** (0–100% bar per city, so small counties stay legible next to large ones, zero duplicate table).
   - Provide sort toggles (`依總數` / `依完成率` / `北到南` with `aria-pressed`), click-through links to `/members?city=<city>`, tabular numerals, accessible `srOnly` summary, and respect `prefers-reduced-motion` (`isAnimationActive={!prefersReducedMotion}`).

---

## 6. Pre-Delivery Verification Checklist

- [ ] No hard-coded hex colors where semantic tokens exist
- [ ] All text/badge/button pairs meet WCAG AA ≥ 4.5:1 contrast
- [ ] Tested mentally/visually for `375px`, `768px`, `1024px`, `1440px` at both `20px` default and `24px` (150%) font scale
- [ ] Keyboard navigable: visible focus rings, `EditableCell` Enter/Space edit, `StatusDropdown` Escape close, dialogs trap focus & restore opener
- [ ] No raw emoji icons in buttons/dialogs
- [ ] `prefers-reduced-motion: reduce` disables non-essential motion
- [ ] Unsaved changes warning active on `InlineEditTable`
- [ ] Dashboard chart includes accessible summary + full data table fallback

---

## 7. Known Scope Boundaries / Follow-up Items

- Root `middleware.ts` currently sits outside `src/` (Next.js ignores it when `src/app/` is present).
- `Header` logout button uses `<form action="/api/auth/logout" method="POST">`, which displays raw JSON instead of redirecting to `/login`.
- `members/[id]` only calls `/api/members/[id]/survey` when `surveyStatus` changes (editing `surveyNote` alone is skipped).
- `next.config.ts` currently disables build-time TypeScript/ESLint errors; run `tsc --noEmit` and `npm run lint` locally where Node.js is installed.
