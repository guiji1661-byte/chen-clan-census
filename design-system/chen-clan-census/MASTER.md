# 宗親普查系統（Chen Clan Census）— Design System MASTER (v1.8.0)

> Source of truth for UI/UX decisions across the Chen Clan Census app.
> Upgraded with `ui-ux-pro-max` **Institutional Trust / Legal & Archive Registry** guidelines using Vanilla CSS Modules in [`src/app/globals.css`](../../src/app/globals.css).

---

## 1. Visual Direction & Pattern

- **Layout Pattern**: `App Shell` (Top Navigation with deep-navy accent bar on desktop / Bottom Navigation on mobile + Filter & Search Bar + KPI Strip + Unified Chart & Progress Grid + Message Board + Data Table / Card List)
- **Style Direction**: `Minimalism & Swiss Style` × `Institutional Trust Registry` (dignified, authoritative, calm, high-contrast, elder-friendly — **light mode only**)
- **Typography**: System CJK sans stack (`-apple-system, 'Noto Sans TC', 'Microsoft JhengHei'`), `tabular-nums` on KPI counts and tabular data, 5-level root scale (`16/18/20/22/24px`, default `20px`).

---

## 2. Color Tokens (WCAG AA ≥ 4.5:1 Verified)

| Role | Token | Value |
|---|---|---|
| Primary (Authority Navy) | `--color-primary` | `#1E3A5F` (hover `#162C49`, dark `#0F233D`) |
| Secondary (Emerald Teal) | `--color-secondary` | `#0F766E` (hover `#0D5F59`) |
| Heritage Gold Accent | `--color-accent` | `#B45309` |
| Background (Alabaster Slate) | `--color-background` | `#F4F6F9` |
| Surface / Card | `--color-surface` | `#FFFFFF` |
| Surface Hover | `--color-surface-hover` | `#F1F5F9` |
| Surface Secondary | `--color-surface-secondary` | `#E9EEF5` |
| Text Primary | `--color-text-primary` | `#0F172A` |
| Text Secondary | `--color-text-secondary` | `#475569` |
| Text Muted | `--color-text-muted` | `#5E6D82` |
| Border / Border Light | `--color-border` / `-light` | `#D5DCE6` / `#E8EDF3` |
| Success | `--color-success` | `#0F766E` |
| Warning | `--color-warning` | `#9A5B00` |
| Danger | `--color-danger` | `#B91C1C` |
| Info | `--color-info` | `#1D4ED8` |

---

## 3. Core Rules

1. **No Raw Brand Hex in Components**: Always reference `var(--color-...)` tokens so theme updates stay single-source.
2. **Icons**: Use `lucide-react` SVG icons exclusively for functional UI (no emoji icons).
3. **Touch Targets**: `48 × 48px` minimum on primary interactive controls.
4. **Dialogs**: Use `ConfirmDialog` / `ConflictDialog` (never native `confirm()` / `alert()`).
5. **Responsive**: All pages adapt seamlessly to Mobile (`< 768px`), Tablet (`768–1023px`), and PC (`1024px+`) with zero page-level horizontal overflow.
6. **Print Safety**: `@media print` forces high-contrast black-on-white typography, independent named pages for route checklists (`8mm` margin + repeating header), and full-bleed `210 × 297 mm` for `WL-9226` labels.
