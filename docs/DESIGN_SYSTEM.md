# Design System — Emerald Finance

## Color Palette

### Emerald Dark
| Token | Hex | CSS Variable |
|-------|-----|--------------|
| Main background | `#101C19` | `--bg-main` |
| Surface background | `#182822` | `--bg-surface` |
| Card background | `#20352D` | `--bg-card` |
| Primary emerald | `#45B88C` | `--emerald-primary` |
| Primary button | `#247F66` | `--emerald-button` |
| Primary text | `#F1F5F3` | `--text-primary` |
| Secondary text | `#A3B8AE` | `--text-secondary` |
| Border | `#30483D` | `--border-color` |
| Income | `#36B37E` | `--color-income` |
| Expense | `#EF7373` | `--color-expense` |
| Warning | `#E5AE55` | `--color-warning` |
| Information | `#6398E8` | `--color-info` |

### Emerald Light
| Token | Hex | CSS Variable |
|-------|-----|--------------|
| Main background | `#F4F8F6` | `--bg-main` |
| Surface background | `#FFFFFF` | `--bg-surface` |
| Card background | `#FFFFFF` | `--bg-card` |
| Primary emerald | `#247F66` | `--emerald-primary` |
| Primary button | `#247F66` | `--emerald-button` |
| Primary text | `#142820` | `--text-primary` |
| Secondary text | `#64786D` | `--text-secondary` |
| Border | `#DCE8E1` | `--border-color` |
| Income | `#16875A` | `--color-income` |
| Expense | `#D64545` | `--color-expense` |
| Warning | `#B7791F` | `--color-warning` |
| Information | `#2B6CB0` | `--color-info` |

## Typography
- **English**: `Inter` (bundled locally via `@fontsource/inter`, SIL OFL 1.1)
- **Sinhala**: `Noto Sans Sinhala` (bundled locally via `@fontsource/noto-sans-sinhala`, SIL OFL 1.1)
- Bundling fonts locally guarantees zero CDN failure offline and accurate Sinhala shaping in both UI and PDF exports.

## Spacing, Geometry & Motion
- 8px spacing rhythm (`gap-2`, `gap-4`, `gap-6`, `p-4`, `p-6`).
- Card radius: `12px–16px` (`rounded-card` = `14px`).
- Minimum interactive touch target: `44px x 44px`.
- Respects `prefers-reduced-motion: reduce`.
- Tabular numerals (`tabular-nums`) for all LKR currency figures.
