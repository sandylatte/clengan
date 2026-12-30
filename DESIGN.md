---
version: alpha
name: Clengan
description: "A phone-first local-only money tracker, shipped as an installable PWA with no build step. Two user-switchable tones share one token vocabulary: Tone A is carbon and volt, a true-black AMOLED canvas (#000000) carrying a high-chroma green accent (#00EB62); Tone B is peach room, a warm light canvas (#F3CEC2) built from a photographic reference where the frame interior reads brighter than the wall. Type is the device's own font for UI and Fira Code for every figure, so digits stay in tabular columns. The system is an app UI, not a marketing canvas: the tallest step in the ramp is the amount field at 34px, headings sit at 16px and below, and depth comes from a three-step surface ladder plus hairline borders. Colour carries meaning only — green for income, red for spending, the accent for the primary action and the active tab. Nothing is decorative."

colors:
  primary: "#00EB62"
  primary-hover: "#3BFF87"
  on-primary: "#04140A"
  active: "#00EB62"
  accent: "#2ED08A"
  destructive: "#F2543D"
  background: "#000000"
  foreground: "#D2D8D5"
  muted: "#0C100E"
  input: "#131816"
  subtle: "#7E938A"
  border: "#1C2420"
  border-strong: "#313D37"
  peach-primary: "#CF9F94"
  peach-primary-hover: "#D7B4AD"
  peach-primary-edge: "#A26A5B"
  peach-on-primary: "#4A2A22"
  peach-active: "#8E3A26"
  peach-accent: "#2D674C"
  peach-destructive: "#9F3B29"
  peach-background: "#F3CEC2"
  peach-foreground: "#4A2A22"
  peach-muted: "#F7DCD3"
  peach-input: "#FBE8E1"
  peach-subtle: "#7E5144"
  peach-border: "#E9C2B5"
  peach-border-strong: "#D9A493"
  tabbar: "color-mix(in srgb, var(--color-muted) 92%, transparent)"
  peach-tabbar: "#EFC5B7"
  scrim: "rgb(0 0 0 / 0.72)"
  peach-scrim: "rgb(74 42 34 / 0.38)"

shadows:
  primary-graphite: "none"
  primary-peach: "0 1px 3px rgba(74,42,34,0.20), 0 1px 2px rgba(74,42,34,0.12)"
  popover-graphite: "0 10px 30px rgba(0,0,0,0.85), 0 0 0 1px rgba(20,40,30,0.9)"
  popover-peach: "0 8px 24px rgba(74,42,34,0.20), 0 2px 6px rgba(74,42,34,0.12)"

typography:
  amount-hero:
    fontFamily: system-ui
    fontSize: 34px
    fontWeight: 300
    lineHeight: 1.2
    letterSpacing: -0.045em
  stat-hero:
    fontFamily: system-ui
    fontSize: 34px
    fontWeight: 300
    lineHeight: 1
    letterSpacing: -0.045em
  draft-amount:
    fontFamily: Fira Code
    fontSize: 30px
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: -0.03em
  stat-net:
    fontFamily: Fira Code
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: 0
  stat-value:
    fontFamily: Fira Code
    fontSize: 16px
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: 0
  title-bar:
    fontFamily: system-ui
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: -0.01em
  body:
    fontFamily: system-ui
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  row-amount:
    fontFamily: Fira Code
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0
  control:
    fontFamily: system-ui
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 0
  section-heading:
    fontFamily: system-ui
    fontSize: 10px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: 0.14em
  supporting:
    fontFamily: system-ui
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  row-meta:
    fontFamily: system-ui
    fontSize: 11px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 0
  stat-label:
    fontFamily: system-ui
    fontSize: 10px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: 0.12em
  field-label:
    fontFamily: system-ui
    fontSize: 11px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: 0.08em
  tab-label:
    fontFamily: system-ui
    fontSize: 11px
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: 0.01em
  column-heading:
    fontFamily: system-ui
    fontSize: 10px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: 0.1em

rounded:
  xs: 3px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  pill: 999px

spacing:
  space-0: 3px
  space-1: 6px
  space-2: 9px
  space-3: 12px
  space-4: 18px
  space-5: 24px
  space-6: 30px

components:
  title-bar:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    typography: "{typography.title-bar}"
    padding: 12px 16px
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    minHeight: 44px
  button-secondary:
    backgroundColor: "{colors.input}"
    textColor: "{colors.foreground}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    minHeight: 44px
  row-action:
    textColor: "{colors.subtle}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    minHeight: 44px
  section:
    backgroundColor: transparent
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    borderTop: "1px solid {colors.border}"
    padding: 32px 0 0
    note: >
      Sections are divided by a rule and by space, not by a filled panel.
      Anything that used to sit on the card fill now sits on the page
      background, which is why the peach subtle, accent and destructive
      values were retuned — see the colour table.
  text-input:
    backgroundColor: "{colors.input}"
    textColor: "{colors.foreground}"
    typography: "{typography.control}"
    rounded: "{rounded.sm}"
    minHeight: 40px
  amount-input:
    backgroundColor: "{colors.input}"
    textColor: "{colors.foreground}"
    typography: "{typography.amount-hero}"
    rounded: "{rounded.sm}"
    minHeight: 60px
  segmented-option:
    backgroundColor: "{colors.input}"
    textColor: "{colors.foreground}"
    typography: "{typography.control}"
    rounded: "{rounded.sm}"
    minHeight: 38px
  segmented-option-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.control}"
    rounded: "{rounded.sm}"
    minHeight: 38px
  tab-item:
    backgroundColor: "{colors.background}"
    textColor: "{colors.subtle}"
    typography: "{typography.tab-label}"
    minHeight: 48px
  tab-item-active:
    backgroundColor: "{colors.background}"
    textColor: "{colors.active}"
    typography: "{typography.tab-label}"
    minHeight: 48px
  ledger-row:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    minHeight: 44px
  budget-dials:
    textColor: "{colors.foreground}"
    typography: "{typography.stat-value}"
    padding: 9px 0
  legend-swatch:
    backgroundColor: "{colors.primary}"
    rounded: "{rounded.xs}"
    size: 10px
---

## Overview

Clengan is a local-only money tracker installed to a phone home screen. It has no server, no accounts, and no build step: the shipped artifact is hand-written HTML, CSS, and ES modules served by a cache-first service worker. Every design decision below follows from that, and from one fact about the product: the user opens it to type a number and leave.

The system ships **two tones the user switches in Settings**. They share one token vocabulary, so no rule outside the two `:root` blocks knows which tone is active. Tone A, graphite and brass, is the default. Tone B, peach room, was derived from a photographic reference the user supplied — a warm monochrome interior where the frame interior reads brighter than the wall, which is why cards in Tone B sit *lighter* than the canvas while cards in Tone A sit darker.

**Key characteristics:**
- **Two tones, one token set.** `--color-primary`, `--color-foreground`, and the rest resolve per tone. Consuming rules are token-only; there are no hardcoded colours below the palette blocks.
- **`--color-active` is split from `--color-primary`.** A fill dark enough to carry white label text is too dark to read as an 11px tab label. One token cannot do both jobs.
- **`--shadow-primary` is a token, not a constant.** Tone A's brass separates from graphite unaided and sets it to `none`; Tone B's pale fill on a pale card is lifted by a shadow as well as bounded by `--color-primary-edge`.
- **The amount field is the tallest thing in the app** at 34px and 60px tall. Headings are 17px and below. This is an app, not a page.
- **Every figure is Fira Code with `tabular-nums`.** Columns of money must align.
- **Money displays as rupiah and stores as cents.** `formatIDR` renders `Rp 300.000` for the screen; `fromCents` renders `300000.00` for the Excel export, which the importer reads back. The two must never be swapped.
- **Colour means something or it is absent.** Green is income, red is spending or a warning, the accent is the primary action and the active tab. There is no decorative colour.
- **Depth is a three-step surface ladder plus hairline borders.** Canvas → card → input, no shadows except the one Tone B needs.

## Colours

### Tone A — carbon and volt (default)

The canvas is `#000000`, chosen for AMOLED: on an OLED panel those pixels are
switched off rather than lit dark grey, which is both the deepest black the
screen can make and the cheapest to display. Every surface above it is a
near-black carrying a green cast rather than a neutral grey — a warm-neutral
ladder underneath a green accent reads as two unrelated palettes stacked.

The accent is volt green `#00EB62`, pinned near the top of its range: a mid-green on true black reads as muted, because there is no lit surface near it to measure against. The sporty read comes from one colour
doing a single job loudly while everything else stays nearly invisible:
high-chroma green on true black is the whole contrast story, so no other
element needs to raise its voice. Spending stays a warm red `#F2543D`, which
does not collide with green the way it collided with the previous brass.

Two consequences worth naming. `--shadow-popover` cannot rely on a soft
shadow, because a gradient over `#000` is invisible; the popover is separated
by its own surface plus a hard edge. And `accent-color` is set at `:root`, so
native controls — radio bullets, checkboxes, spinners — paint in the tone
instead of the browser's blue, which was the only colour on screen coming
from outside the palette.

| Token | Value | Ratio | Use |
|---|---|---|---|
| `{colors.primary}` | #C8A15A | 7.4:1 on card | Primary button fill, bar leading edge, selected segment |
| `{colors.primary-hover}` | #D9B978 | | Hovered primary button |
| `{colors.on-primary}` | #1A1408 | 7.7:1 on primary | Label on the primary fill |
| `{colors.active}` | #D9B978 | | Active tab label and icon, focus ring |
| `{colors.accent}` | #4FA96B | 6.1:1 | Income figures, success status |
| `{colors.destructive}` | #DF6B60 | 5.4:1 | Spending figures, errors, negative remaining |
| `{colors.background}` | #0D0E10 | | Page canvas, tab bar |
| `{colors.foreground}` | #EDEEF0 | 15:1 | Body and figures |
| `{colors.muted}` | #17191C | | Card surface, file-button surface |
| `{colors.input}` | #1E2125 | | Form field surface |
| `{colors.subtle}` | #8B9099 | 6.1:1 | Section headings, row meta, inactive tabs, supporting copy |
| `{colors.border}` | #232629 | | Card and row hairlines |
| `{colors.border-strong}` | #3A3E44 | | Field borders, the rule above the savings row |

### Tone B — peach room

The canvas is `#F3CEC2`. The palette holds one hue family throughout; income green and spending red are both pulled toward it rather than sitting on top of it as foreign accents.

| Token | Value | Ratio | Use |
|---|---|---|---|
| `{colors.peach-primary}` | #CF9F94 | 1.78:1 on card | Primary button fill, and the selected segment. A step deeper than the #D7B4AD it replaced on 2026-11-03, which read as a disabled button beside Delete |
| `{colors.peach-primary-hover}` | #D7B4AD | | Hovered primary button |
| `{colors.peach-primary-edge}` | #A26A5B | 3.4:1 on card, 3.04:1 on page | 1px edge of the primary fill and the selected segment; carries the boundary the pink cannot. Tone A's edge is the volt fill itself |
| `{colors.peach-on-primary}` | #4A2A22 | 5.49:1 on primary | Label on the primary fill |
| `{colors.peach-active}` | #8E3A26 | 4.8:1 on the tab strip | Active tab label and icon |
| `{colors.peach-accent}` | #2D674C | 4.57:1 | Income figures |
| `{colors.peach-destructive}` | #9F3B29 | 4.60:1 | Spending figures, errors |
| `{colors.peach-background}` | #F3CEC2 | | Page canvas |
| `{colors.peach-foreground}` | #4A2A22 | 13:1 | Body and figures |
| `{colors.peach-muted}` | #F7DCD3 | | Card surface |
| `{colors.peach-input}` | #FBE8E1 | | Form field surface |
| `{colors.peach-subtle}` | #7E5144 | 4.58:1 | Section headings, row meta, supporting copy. Darkened when the card fill was removed: on the page background the old value fell to 3.96:1 |
| `{colors.peach-border}` | #E9C2B5 | | Card and row hairlines |
| `{colors.peach-border-strong}` | #D9A493 | | Field borders |
| `{colors.peach-tabbar}` | #EFC5B7 | | Tab strip, a step off the canvas |

**The pink button and the 3:1 floor.** The user asked repeatedly for a light pink button, and no pink light enough to read as pink reaches 3:1 on a pale card. Until 2026-11-03 that was an accepted shortfall (fill #D7B4AD, 1.5:1, bounded only by a shadow), and a critique found it read as disabled beside the edit dialog's red Delete. The fill is now a step deeper (#CF9F94) and a 1px `--color-primary-edge` (#A26A5B) carries the boundary at 3.4:1 on the card and 3.04:1 on the page, so the button stays pink and the exception is gone. The label holds 5.49:1.

## Typography

### Families

- **The device's own font** (`system-ui`) — every piece of UI text. Fira Sans was meant to be here until v155, but the vendored file was the Cyrillic subset, so the app had always been seen in the system font. The owner chose to keep it.
- **Fira Code** — self-hosted variable WOFF2 at `vendor/fira-code.woff2`, weight range 400–700. Every figure, always with `font-variant-numeric: tabular-nums`.

Fira Code is in the service worker shell, so figures keep their type offline. Nothing loads from a CDN.

### Ramp

This is an app ramp, not a marketing ramp. The largest step belongs to a data figure, not a heading.

Every step moved down one notch when the app read as too zoomed-in on a phone. The two heroes met at 34px in the process and were left there rather than invented apart: the balance and the amount field never share a screen, so nothing is comparing them.

**One step does not scale: a form field stays at 16px.** iOS Safari zooms the page when a field below 16px takes focus and does not zoom back out, so `input, select` overrides `{typography.control}` with an explicit size. That is why the control step reads 13px here and 16px in a field.

| Token | Size | Weight | Tracking | Use |
|---|---|---|---|---|
| `{typography.stat-hero}` | 34px | 300 | -0.045em | The balance, the one number on the Summary fold |
| `{typography.draft-amount}` | 30px | 500 | -0.03em | Newest unsaved draft in Chat |
| `{typography.amount-hero}` | 34px | 300 | -0.045em | The Add form's amount field |
| `{typography.stat-net}` | 18px | 400 | 0 | The month's net |
| `{typography.stat-value}` | 16px | 500 | 0 | Income and spent totals |
| `{typography.title-bar}` | 16px | 600 | -0.01em | Sticky view title |
| `{typography.body}` | 15px | 400 | 0 | Body, row titles, form values |
| `{typography.row-amount}` | 14px | 500 | 0 | Amount on a ledger row |
| `{typography.control}` | 13px | 400 | 0 | Buttons and status lines — but see the 16px field note above |
| `{typography.supporting}` | 12px | 400 | 0 | Hints, budget note, budget figures |
| `{typography.row-meta}` | 11px | 400 | 0 | Date, account and note beneath a row title |
| `{typography.field-label}` | 11px | 600 | 0.08em | Form field labels |
| `{typography.tab-label}` | 11px | 400 | 0.01em | Tab bar labels |

### Principles

- **Figures never fall back to the UI face.** Any element showing money carries `.amount`, which sets Fira Code and tabular numerals.
- **Positive tracking marks taxonomy.** The three uppercase steps — section heading, stat label, column heading — track positive. Everything else tracks zero or negative.
- **17px is the ceiling for text.** Anything larger in this system is a number.
- **Two steps at 13px and two at 11px** differ by weight and case, not size. Adding a size step to separate them would be the wrong fix.

## Layout

### Spacing

Base unit 4px. Tokens run `{spacing.space-0}` 4px through `{spacing.space-6}` 48px.

Card interior padding is `{spacing.space-4}` 24px. View padding is 12px on top and a 16px side gutter (`--gutter`); the sticky title bar bleeds out by the same gutter.

### Container

`.view` is `max-width: 620px; margin: 0 auto`. The app is phone-first, but a laptop should not get 1400px-wide inputs.

`body` carries `padding-bottom: calc(58px + env(safe-area-inset-bottom))` to clear the fixed tab bar: its 49px (48px items plus the top hairline) and a step of air, plus the home-indicator inset on a notched phone.

### Title bar

The `h1` is a sticky bar, not a display heading. The tab bar already names the view, so the title stays out of the way and lets content own the fold. It is a flex row: the view name on the left, and a right slot that carries live context — the running account total on Add. A bar that only repeats the highlighted tab label has not earned its space.

## Elevation and depth

| Level | Treatment | Use |
|---|---|---|
| 0 | `{colors.background}`, no border | Canvas, tab bar, ledger rows at rest |
| 1 | `{colors.muted}` + 1px `{colors.border}` | Cards |
| 2 | `{colors.input}` + 1px `{colors.border-strong}` | Form fields inside a card |
| Focus | 2px `{colors.active}` outline, 2px offset | Any focused control |

Depth is surface plus hairline. There are exactly two shadow tokens, and no
rule may cast a shadow that is not one of them.

`--shadow-primary` is `none` in Tone A and a two-layer contact-plus-diffusion
shadow in Tone B, where it is the only thing marking the primary button's edge.

`--shadow-popover` is for a layer that genuinely floats above the page — today
only the calendar. It is defined in both tones because a resting surface and a
floating one are different problems: Tone A needs a cast shadow here even
though it needs none at rest. Both are tinted from the tone's own foreground,
never black. A black cast on peach reads grey and drains the hue out of the
surface beneath it.

## Motion

Direction M2, "paper": a surface has weight and comes from somewhere. One
curve for the whole app — `cubic-bezier(0.22, 1, 0.36, 1)`, a hard start
decelerating to a stop. Deliberately not an overshoot: a budget bar that
springs past its stop draws a number that is not true.

Three durations, and every animation uses one of them.

| Token | Value | For |
| --- | --- | --- |
| `--dur-fast` | 140ms | a control acknowledging a press (3% scale) |
| `--dur` | 300ms | a surface arriving or leaving |
| `--dur-slow` | 620ms | a value being drawn |

- **Views slide with the tab order.** Right along the bar arrives from the
  right, back arrives from the left. `VIEW_ORDER` in `app.js` is the source of
  that direction, not the DOM. All views take the same slide and nothing
  else on arrival (Add and List used to opt out; the owner asked for one
  consistent arrival in v117).
- **The tab marker is one element** moved by transform. A `::before` on the
  current button cannot travel between elements, so it used to teleport while
  the view slid.
- **Charts animate on arrival, never on repaint.** The Summary re-renders
  after every save; `is-entering` is added by `compose()` and removed after a
  second, so bars grow and slices land only when someone is looking. A change
  of month or period counts as an arrival (the page turned); a save does not.
  On the List the same class settles the rows in.
- **A Settings page slides out of the rail.** Picking a section adds
  `is-opening` for one `page-in` (12px, `--dur`), removed on `animationend`.
  Never keyed on `[hidden]`: that restarts whenever the Settings view itself
  appears and stacks a second animation inside the view's slide, which is
  what made arriving at Settings look glitchy before v117.
- **Popovers unfold from their field.** Calendar, month grid and dropdown
  lists drop 6px into place at `--dur` (`pop-in`), upward when they open
  upward.
- **`body` clips `overflow-x`.** The slide translates a full-width section
  26px sideways, which makes the document 401px wide on a 375px phone for the
  length of the animation.
- Everything is disabled under `prefers-reduced-motion: reduce` by the
  existing global rule.

## Components

**`title-bar`** — Sticky, `backdrop-filter: blur(12px)` over an 88%-opaque canvas, 1px bottom border. Flex row, `justify-content: space-between`, baseline aligned. The right slot hides itself when empty via `:empty`.

**`button-primary`** — `{colors.primary}` fill, `{colors.on-primary}` label, no border, `{rounded.md}`, `min-height: 44px`, full width inside a form. Carries `--shadow-primary`. The pressed state is `filter: brightness(0.92)`, which works in both tones without a second token.

**`button-secondary`** — `button.secondary`: the second action on a page (Remove sample data, Copy diagnostics, Create account). The primary's size, shape and type, in the dialogs' Cancel look: `{colors.input}` fill, 1px `{colors.border-strong}`, `{colors.foreground}` label; hover lifts to `{colors.muted}`. A plain `<button>` with no class renders as the browser's own grey box, so every button in the app takes one of primary, secondary, row-action, chip or a component class.

**`row-action`** — `button.ghost`: a word-button inside a list row (Edit on a month plan, Delete on a recurring rule). No fill or border, `{colors.subtle}` label, a 44px target, hover fills `{colors.input}` and the label goes `{colors.foreground}`.

**`card`** — `{colors.muted}` on canvas, 1px `{colors.border}`, `{rounded.lg}` 16px, 24px padding. Cards are never nested.

**`amount-input`** — The Add form's first field and the tallest control in the app: `min-height: 60px`, 34px in the UI font at weight 300, right-aligned. `inputmode="numeric"` so phones open the number pad.

**`segmented-option`** — The expense / income / transfer radio group, rendered as three labels. The checked one uses `:has(input:checked)` to take the primary fill plus `--shadow-primary`. The radio inputs are invisible (still focusable); keyboard focus outlines the label.

**`tab-item`** — Add, List, Summary and Settings, with Chat immediately after Add when a key or unsaved drafts exist. Flex column, icon over label, `min-height: 48px`, `max-width: 155px` each. Icons are inline Lucide SVG at 20px, stroke 1.75, one consistent weight. The active item is marked by `aria-current="page"` and takes `{colors.active}`.

**`chat-spotlight`** — The message box sits above one list, newest first. The newest draft shows its signed amount in Fira Code, then labeled details and separate Discard and Save buttons. Transfers show both accounts and an unsigned amount. Earlier drafts stay compact so more fit on a phone. Their actions are in the editor, one tap away. Tapping any draft opens it in the Add form. The Chat tab counts unsaved drafts. Both tones use the existing surfaces, amount colors and Lucide icons.

**`ledger-row`** — `min-height: 44px`, `{rounded.md}`, title over meta on the left, amount right, delete button at the end. Hover lifts to `{colors.muted}`. A transfer whose two halves are both listed is one row, drawn from its outgoing half: meta `From → To`, amount unsigned in `{colors.subtle}` (net unchanged). With an account filter showing one half, that half shows alone, signed.

**`pie`** — Spending share on Summary, a ring capped at 240px (chosen
2026-10-06 over a softened category-colour ring and a stacked bar). One hue:
the four largest categories take the tone's `--ring-1..4` steps, every one
3:1 or more on the card. Carbon steps from `{colors.active}` toward
`{colors.muted}` (75 / 57 / 45%); peach steps *darker*, from
`{colors.foreground}` through `{colors.active}`, because the rust is only
5.8:1 on the card and a paler step vanished there (v139). Everything past the
four folds into one Other slice in a grey (`--ring-other`), drawn at half the
ring's width, with an outlined legend swatch — told apart by shape, not only
tone. `chartSlices()` in `rollup.js`. A tail of one category is left as itself.
Category colours are not used on the ring; they stay on the List's rails.
`--color-active`, not `--color-primary`, because the peach primary is a pale
pink fill a ring segment would barely show in. Each slice is the same circle path
stroked with one dash (`pathLength="100"`, so a dash is its percentage),
starting at twelve and running clockwise; neighbours are parted by a 1.2%
gap, never outlined. No percentages on the ring — the legend carries every
share. The centre carries the period's total spent in the short form
("Rp 13,5 jt"). Its two filters are compact pills (`{rounded.pill}`) on one
line, labelled for screen readers only.

**`privacy-eye`** — Amounts are masked until an eye is tapped. The eye in
every title bar is the **master**: all in step, 44px, `{colors.subtle}`
closed and `{colors.active}` open. A **section eye** (36px, 18px icon, pulled
into its heading's line by negative margins) sits at the end of each Summary
card heading (Balance in the stats card's label row, Spending by category,
Budget, Savings by fund, Balances) and at the end of the List's filter row
for the rows' amounts. A section eye overrides the master for its section
only; tapping the master sets every section back to following it. While a
section disagrees, the master shows **mixed**: open eye in `{colors.subtle}`,
`aria-pressed="mixed"`, and its tap hides everything. Title-bar
figures, Settings and dialogs answer to the master alone. Leaving the app
hides everything.

**`list-filters`** — Category and account pills on the List, the same
compact `{rounded.pill}` pills as the chart filters, sharing a line with the List's section
eye. They narrow whatever is listed: the period, or a search across every
month. The List's title-bar net always nets exactly what is listed, labelled
with the period ("Oct", "2026", "All time") or "Listed" while a search or
filter is on.

**`pin-dialog`** — The shared prompt dialog in PIN mode: a password field
with the number pad, four digits, Fira Code with 0.5em tracking, centred. A
wrong try clears the field and says how many tries are left; while locked it
says how long. Settings → Privacy holds whether amounts open hidden (the default) or shown — per device, forced hidden while a PIN is set — and set / change / remove, a
"Forgot the PIN?" that removes it after an hour, and the frequency as three
plain radios at 44px rows.

**`select`** — Every picker in the app is a real `<select>` with the app's
own list drawn over it (`picker.js`). The native control on a phone opens the
platform's wheel or sheet — browser chrome in the platform's colours, and on
Android a second tap on "Done" to commit. Here the button is drawn exactly as
the select was (`appearance: none`, `currentColor` chevron) and opens a list in
the calendar's popover: one tap on an option is the choice. The `<select>`
stays underneath as the source of truth, so every `.value` read, `change`
listener and options rebuild keeps working, and a `required` select can still
block a submit and show its bubble. Never a `datalist`-backed input: a
datalist gives no visible sign a list exists and silently accepts anything
typed, which is how one account became two. A list with no room below opens
upward.

**`date-field`** — The app's own calendar popover (`calendar.js`), because
the native date popup is browser chrome. The month picker (`picker.js`) is the
same popover holding twelve months; it replaces every `<input type="month">`.
In the heading, the month name and the year are `.calendar__jump` buttons
(faint `{colors.input}` fill, so they read as tappable without hover): the
month opens the twelve months of that year, the year opens a page of twelve
years paged by twelve, and a choice returns to the days. The month picker's
year does the same. The popover always opens on its first view.

**`settings-rail`** — Settings is one page at a time, chosen from a rail of
five pages on the right (Money, Budget, Privacy & look, Data, About; `GROUPS`
in `settings.js`, v138 — eleven was too many to scan). A page shows its
sections stacked, one card each, 12px apart; a section in no group gets a page
of its own. The rail (chosen 2026-10-06 over a slide-in index and a wide
labelled list). On a phone the rail is 64px: each section's icon over a
one-word name at 13px (11px until v142), so the page keeps most of the width. At 640px and up it
widens to 172px and shows full names in a row. The open section is
`aria-current="page"`, marked quietly (v124, asked for as subtler): no fill
and no box; its name goes `{colors.foreground}` at weight 600, its icon
`{colors.active}`, and a 2px × 20px `{colors.active}` mark sits on the rail's
own hairline beside it, like the tab bar's marker on its top edge. The search above reads every
word inside every section (labels, hints, list rows, dropdown options, the
rail's own short names). Sections that do not match are dimmed to 35%, never
removed, so the rail keeps its shape under the thumb; matches inside the open
page get a 2px `{colors.active}` outline. The rail is built from the sections
by `settings.js`, so it cannot drift from them. The last section opened is
remembered per device.

**`legend-row`** — The spending ring's legend: swatch, name, share and exact amount per slice, on hairlines. No bar is painted behind the row any more (until v119 it doubled as a bar chart in `{colors.bar}`; with the ring drawing the proportions, the second set of blocks was what made the card read as saturated). The categories folded into Other follow it as sub-rows: no swatch, indented to the label column, in `{colors.subtle}`, same size so the columns align.

**`budget-dials`** — The Summary's Budget card, answer first (chosen
2026-10-06 over rows on a rail and a one-bar month). One row per bucket on
hairlines — never a bordered pod inside the card, which was a nested card.
Left, a 32px dial (`pathLength="100"` arc from twelve) for how much of the
bucket is used, in `{colors.active}`, a full `{colors.destructive}` circle once
over, `{colors.accent}` for savings against its target. Right, a 12px label
("Flexible · 135% of Rp 3.960.000") over the answer at 16px: what is left, or
what is over in `{colors.destructive}`. The percent stays readable while
amounts are masked, like the ring's shares. The dials draw on arrival
(`dial-draw`, `--dur-slow`). Below the note, in the Month view only, a
**Category limits** group (a `group__heading`, then the same dials) has one
row per category with a limit in force: "Food & Drinks · 50% of
Rp 2.000.000" over what is left or over. A zero limit reads "no spending
planned" and fills red at the first rupiah. The card shows; it does not
edit. Its one **Edit budget** chip opens Settings → Budget split, the single
home for the split, month plans and limits; there a month picker opens one
dialog listing every spending category, name left and a 150px amount field
right on one line each.

**`funds-table`** — The Summary's Savings by fund card (chosen 2026-10-06
over hairline rows and answer-first dials). A 10px bar of the split, one
segment per fund in proportion to its share, parted by 2px gaps and stepping
from `{colors.accent}` toward the card (100% down to 25%); it unrolls from the
left on arrival (`bar-grow`, `--dur-slow`). Under it a real `<table>`: swatch
and fund name (ellipsised), this period's amount exact, and the year so far
in the short form at one fixed decimal ("Rp 14,0 jt") in `{colors.subtle}`,
so the names keep their width at 375px. A Total row in `<tfoot>` over a
hairline. The share is drawn only by the bar, so each name carries it in
visually hidden text. In the Year view the year column is dropped and the
one column is exact. The note beneath shares `#budget-note`'s 12px subtle
style.

**`category-colour`** — Thirteen curated colours (`CATEGORY_COLOURS` in
`budget.js`), data rather than theme: they paint the same in both tones, on
the List's rails and legend swatches (not on the spending ring). All sit at
one lightness, 4.4:1 on the graphite page and 3.3:1 on the peach page, and
carry identity by hue and saturation. Ten until v125, when Azure, Mauve and
Slate were added; `test/ordering.test.js` holds every colour to 3:1 on both
pages and every pair to an OKLab distance of at least 0.055 (the closest
original pair is 0.058), so a twin cannot slip in.

**`app-version`** — Settings → App version names the cache serving the page,
then "Updated 6 Oct 2026." and a What's new list for that version from
`changelog.js`, with every earlier version folded under an "Earlier updates"
disclosure. The block is `data-nosearch`: its notes name other sections'
features and would match every Settings search.

## Do's and don'ts

### Do

- Add colours as tokens in **both** `:root` blocks. A rule that names a hex directly has broken the tone switch.
- Give any element showing money the `.amount` class.
- Measure a new colour against the surface it actually sits on, in the browser, not against an assumed one.
- Keep tap targets at 44px or more.
- Let every text field's return key say Done. `app.js` sets `enterkeyhint` on each one, and on a touch screen Done closes the keyboard and nothing else — saving is the Save button's job.
- Use inline Lucide SVG at one stroke weight for icons.
- Bump `CACHE` in `sw.js` whenever a shell file changes, and add new shell files to `SHELL`.

### Don't

- Don't use `--color-primary` as a small-text colour. That is what `--color-active` is for.
- Don't reach for `--color-destructive` decoratively. Red means spending, an error, or a figure the user cannot reconcile.
- Don't add a size step to separate two roles that differ by weight or case.
- Don't nest cards.
- Don't let a heading exceed 17px. Numbers may; text may not.
- Don't cast a shadow that is not `--shadow-primary` or `--shadow-popover`. Depth here is surface and hairline; a literal rgba shadow will be the wrong colour in one of the two tones.
- Don't put `formatIDR` output anywhere a machine reads it. The export column is `fromCents`, and the importer parses its own output.
- Don't reach for a `datalist`. If a field offers a list, it is a `select`.
- Don't give a chart a categorical palette. One hue, stepping toward the card.

## Responsive behaviour

The layout is a single column at every width; `.view` caps at 620px and centres. There is one breakpoint, 640px, where the Settings rail widens from icons to full names.

Tap targets: buttons hold 44px, tab items 48px, the amount field 60px. Text fields are 40px on purpose: they are stepped through in order rather than stabbed at, and seven at 44px made the Add screen taller than the phone.

## Known gaps

- Hover states are unverified on a real device. The agent browser pane runs hidden, so CSS transitions never complete and `getComputedStyle` returns the pre-transition value indefinitely. Tab and button states are worth a glance on a phone.
- There is no loading state anywhere. Every read is IndexedDB on the local device and completes within a frame.
