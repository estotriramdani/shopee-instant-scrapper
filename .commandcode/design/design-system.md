# Design System: Pesanan Instant

**Register:** Product. Internal operations dashboard that lists Shopee instant orders synced from the browser scrap and lets an operator mark them as processed.

Source of truth for tokens: `public/styles.css` (`:root` custom properties). Every value documented below exists as a real CSS custom property consumed by the dashboard.

## Color system

Light only (`color-scheme: light`). Warm neutral chrome tinted toward the accent hue (hue 65), with a burnt orange accent tied to the Shopee order domain. Accent stays rare: primary action, active filter underline, link, focus ring.

| Token | OKLCH | Hex | Role |
|---|---|---|---|
| `--bg` | `oklch(0.972 0.007 65)` | `#f9f5f1` | Page background |
| `--surface` | `oklch(0.998 0.002 65)` | `#fffefd` | Panels, sticky header, inputs, toast |
| `--surface-muted` | `oklch(0.955 0.008 65)` | `#f4efeb` | Table head, chips, skeleton blocks, hover fill |
| `--surface-hover` | `oklch(0.967 0.007 65)` | `#f8f3ef` | Row and filter hover |
| `--surface-done` | `oklch(0.955 0.007 65)` | `#f4efeb` | Processed row tint |
| `--border` | `oklch(0.885 0.011 65)` | `#ded8d2` | Panel edges, row dividers |
| `--border-control` | `oklch(0.63 0.02 65)` | `#92877d` | Control boundaries (buttons, inputs, toast) |
| `--text` | `oklch(0.24 0.014 55)` | `#251e19` | Primary text |
| `--text-muted` | `oklch(0.47 0.018 55)` | `#635851` | Secondary text, metadata, labels |
| `--accent` | `oklch(0.53 0.17 35)` | `#b93917` | Primary action fill, active filter underline, link |
| `--accent-hover` | `oklch(0.46 0.16 35)` | `#9d2602` | Primary hover |
| `--accent-active` | `oklch(0.41 0.145 35)` | `#871e00` | Primary active |
| `--accent-text` | `oklch(0.99 0.004 65)` | `#fefbf9` | Text on accent |
| `--accent-soft` | `oklch(0.945 0.028 45)` | `#fee8de` | Active filter count chip, text selection |
| `--success` | `oklch(0.44 0.105 150)` | `#1b6231` | Processed badge text |
| `--success-soft` | `oklch(0.95 0.035 150)` | `#dff6e2` | Processed badge fill |
| `--danger` | `oklch(0.47 0.16 25)` | `#a12628` | Error notice border/text, error toast |
| `--danger-soft` | `oklch(0.955 0.025 25)` | `#ffeae8` | Error notice fill |
| `--focus` | alias of `--accent` | `#b93917` | Focus ring color |

## Typography

- `--font-sans`: `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "Helvetica Neue", Arial, sans-serif`. System stack is a deliberate choice for a dense operator tool; no display face.
- `--font-mono`: `ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace`. Used by `.mono` for order numbers, tracking numbers, and tabular figures.

| Token | Value | Use |
|---|---|---|
| `--text-xs` | 0.75rem (12px) | Metadata, chips, table column headers, field labels |
| `--text-sm` | 0.8125rem (13px) | Buttons, order heading, product body small |
| `--text-base` | 0.875rem (14px) | Body, item names, prices, inputs, filter tabs |
| `--text-md` | 1rem (16px) | Empty-state title |
| `--text-lg` | 1.25rem (20px) | Page title |

Weights: `--weight-medium` 500, `--weight-semibold` 600, `--weight-bold` 650. Body line-height 1.45; headings 1.25–1.35.

## Spacing scale

Base unit 4px. Steps: `--space-1` 4px, `--space-2` 8px, `--space-3` 12px, `--space-4` 16px, `--space-5` 24px, `--space-6` 32px, `--space-7` 48px.

## Component tokens

- Radius: `--radius-sm` 4px (chips, badges, thumbnails, count chips), `--radius-md` 6px (buttons, inputs, toast, notice), `--radius-lg` 8px (order list panel, empty state). Avatars are circular (50%) as a deliberate role exception. No pill radii.
- Elevation: border-first. Only the toast carries `--shadow-toast`: `0 2px 8px oklch(0.24 0.014 55 / 0.14), 0 0 0 1px oklch(0.24 0.014 55 / 0.05)`.
- Focus ring: `2px solid var(--focus)` with `outline-offset: 2px` (inputs 1px), visible via `:focus-visible` only.
- Order grid: `--order-columns`: `minmax(180px, 1fr) minmax(220px, 1.45fr) minmax(110px, 0.7fr) minmax(130px, 0.85fr) minmax(160px, 1fr) minmax(170px, max-content)`. Collapses to a 2-column block at ≤1180px and 1 column at ≤720px, where cell labels come from `data-label`.
- Content width: `--content-width` 1400px.

## Button system

`.btn` base: min-height 36px, padding `0 var(--space-3)`, radius `--radius-md`, 13px semibold text, nowrap. `.btn--small` drops to 32px min-height; `@media (pointer: coarse)` raises every button, small button, and filter to 44px.

- Primary `.btn--primary`: `--accent` fill with `--accent-text`; hover `--accent-hover`; active `--accent-active`. Reserved for "Tandai sudah diproses".
- Secondary `.btn--secondary`: `--surface` fill, 1px `--border-control` border, `--text` label; hover `--surface-muted`. Used for "Muat ulang", "Coba lagi", and empty-state actions.
- Ghost `.btn--ghost`: transparent, `--text-muted` label; hover `--surface-muted` + `--text`. Used for "Batalkan" and the topbar "Uji suara alarm".
- Disabled: opacity 0.58, `not-allowed` cursor. Loading swaps the label to "Menyimpan…" or "Membatalkan…" in place.

Filter tabs `.filter`: 40px min-height, 14px medium muted text. `aria-pressed="true"` gets bold `--text`, a 2px `--accent` underline, and an `--accent-soft` count chip. The default tab on load is "Belum diproses".

- New-order notice `.new-order-notice`: fixed panel (top-right desktop, top overlay mobile) shown when the 1-minute poll detects new orders. `--surface` fill, 1px `--border-control`, `--radius-lg`, `--shadow-toast`, `--accent` dot, rows separated by `--border`; footer holds primary "Lihat pesanan" and ghost "Uji suara alarm" (revealed only when audio playback is blocked). While visible the document title becomes `(N) Pesanan baru · Pesanan Instant`. Newly detected rows also carry `.badge--new` (`--accent-soft` fill, `--accent-hover` text, label "Baru") until the notice is dismissed; the order list sorts pending first, then by `addedAt` descending so the newest order sits on top even after a full scrape replace.

## Motion

- `--duration-fast` 120ms: hover, active, row background.
- `--duration-base` 180ms: toast enter and exit.
- `--ease-out`: `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Skeleton pulse: opacity 1 → 0.5 → 1 over 1.4s ease-in-out.
- Only `transform`, `opacity`, and colors animate. `prefers-reduced-motion: reduce` disables transitions and the skeleton animation.

## Anti-references

- No gradients, glassmorphism, glow, or theatrical drop shadows.
- No pill-shaped buttons or badges, no nested cards; orders are rows in one bordered panel separated by dividers.
- No display fonts in controls or tables.
- No emoji, exclamation points, em dashes, or Title Case button labels.
- No accent color on secondary, cancel, or decorative roles.
- No dark mode variant in this build.

## Not yet tokenized

- Breakpoint values (1180px, 720px), the 40px filter height, and the 44px coarse-pointer hit height are layout literals, not custom properties.
- Avatar circular radius (50%) and the check icon stroke width (1.8) stay component-local by design.
- The injected Shopee scrape widget (Shadow DOM markup inside `scrape-orders.js`) mirrors the palette as its own local custom properties because it runs on the Shopee page and cannot link `public/styles.css`.
