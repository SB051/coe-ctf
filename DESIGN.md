# CoE CTF design system

Status: v2 "console" theme (replaces the v1 oscilloscope theme). Owned by the foundation team.
Slice agents read this and use `apps/web/src/components/ui/*` and the three shells; they do not
restyle them. Request changes via the process in CONVENTIONS.md.

## 1. Subject, audience, job

- **Subject**: the CTF and learning platform of a Computer Engineering department. The room it
  lives in: a lab at night during a competition, screens on, lights low, people concentrating.
- **Audience**: Thai university and high-school students (mostly on laptops in a lab, often on
  phones while waiting) and the staff who run competitions.
- **Primary jobs**: during a competition, find a challenge, submit a flag and see your rank,
  fast and without ambiguity. Between competitions, work through a course page by page.

Owner direction (firm): black, blue, white only. Dark console is the signature; light mode is
the same system inverted. Technical and calm, not a hacker movie, not generic AI dark mode.

## 2. What we keep from earlier versions

**Phosphor icons**, the **left sidebar for admin**, the type families for text and code, the
Thai copy voice (section 3.6), the component APIs. Everything about the v1 oscilloscope theme
(dark instrument chrome, the logic-level line, the yellow accent, per-category colours,
instrument copy) is gone.

## 3. Plan

### 3.1 Color

Two modes, one set of token names. Values are exact hex; greys are pure neutrals derived from
black and white (no tint), blues are the only hue. Red exists for errors only.

| Token | Dark (signature) | Light | Role |
|---|---|---|---|
| `paper` | `#000000` | `#FFFFFF` | Page background. True black / true white, not a tinted near-black. |
| `surface` | `#000000` | `#FFFFFF` | Panels, inputs, dialogs. Same as paper on purpose: regions are drawn by rules, not by lifting cards. |
| `raised` | `#141414` | `#F3F3F3` | The only grey fill: hover rows, inset notes, code, dialog footer, progress track. |
| `line` | `#2E2E2E` | `#E0E0E0` | Hairline rules between rows and around panels. |
| `line-strong` | `#6B6B6B` | `#767676` | Control borders, table header rule. >= 3:1 against paper (non-text contrast). |
| `ink` | `#FFFFFF` | `#000000` | Text. |
| `ink-2` | `#A3A3A3` | `#595959` | Secondary text. |
| `accent` | `#6EA2FF` | `#1450D8` | Bright blue: links, focus ring, active marker, success, timers, the challenge bar. Text-safe on paper. |
| `accent-fill` | `#5B93FF` | `#1450D8` | Primary button / strong badge fill. |
| `on-accent` | `#000000` | `#FFFFFF` | Text on `accent-fill`. Dark mode puts black text on bright blue (keeps the fill bright instead of a muddy mid-blue). |
| `deep` | `#0B2C86` | `#0B2C86` | Deep blue: course cover fallback, text selection. White on it. |
| `danger` | `#FF7A6E` | `#B3261E` | Errors, destructive actions, suspended accounts. Never decoration. |

Computed WCAG ratios (both modes, all >= AA):

| Pair | Dark | Light |
|---|---|---|
| ink on paper | 21.0 | 21.0 |
| ink-2 on paper / on raised | 8.3 / 7.3 | 7.0 / 6.3 |
| accent on paper / on raised | 8.3 / 7.3 | 6.6 / 6.0 |
| on-accent on accent-fill | 7.1 | 6.6 |
| danger on paper / on raised | 8.3 / 7.3 | 6.5 / 5.9 |
| white on deep | 12.2 | 12.2 |
| line-strong on paper (control borders, 3:1 rule) | 3.9 | 4.5 |

**Status colours.** Success is blue, not green: a correct flag is the accent doing its normal
job ("this is the state you were aiming for"), and adding green would make a fourth hue. The
success message also carries a check icon and words, so it never depends on colour. Errors use one
restrained red (`danger`), always paired with text that says what to do next. There is no
warning yellow: warnings are neutral inset notes (`raised` + `line-strong`) with a warning icon.

**Categories are not colour-coded.** A category is an icon + its name (`CategoryLabel`), all in
ink. The icon is chosen from the name (`categoryIcon`, keyword match: web, crypto, pwn, reverse,
forensics, network, osint, stego, hardware, misc; anything else gets a folder). There is no
category colour column in the DB and no colour picker in the admin.

### 3.2 Type

- **Display: Bai Jamjuree** 600/700 (Cadson Demak, Thai + Latin). Squared terminals read as
  engineered without the esports look. Page titles, big numbers (scores, ranks, timer), wordmark.
  Reconsidered and kept: its squared shapes suit a console better than a rounder Thai display
  face, and Chakra Petch (the obvious "cyber" choice) is overused.
- **Text/UI: IBM Plex Sans Thai** 400/500/600. Loopless modern Thai, pairs with Plex Mono.
- **Mono: IBM Plex Mono** 400/500. Only flags, answers, code, file names, join codes. Never
  for labels, nav, headings or small data.

Scale (major third, 16px base). Thai needs taller lines than Latin.

| Token | Size / line-height | Use |
|---|---|---|
| `text-xs` | 12.8 / 1.6 | badges, table meta |
| `text-sm` | 14 / 1.65 | secondary UI, table cells, nav |
| `text-base` | 16 / 1.75 | body, inputs |
| `text-lg` | 20 / 1.5 | panel titles, row scores |
| `text-xl` | 25 / 1.35 | page titles on phones |
| `text-2xl` | 31 / 1.3 | page titles, stat values |
| `text-3xl` | 39 / 1.2 | hero on phones |
| `text-4xl` | 49 / 1.15 | hero |

Rules: no all-caps anywhere (Thai has no case; Latin labels are sentence case); no eyebrow
labels above headings; never letter-space Thai; scores, timers and ranks use `tabular-nums`;
body measure max ~70 Thai characters (`max-w-prose`). Hierarchy comes from size and weight
steps, not from colour: a page has one display-face title, panels have `text-lg` titles,
everything else is the text face.

### 3.3 Layout

- 4px spacing grid. Page gutters 16px mobile, 24px tablet, 32px desktop. Content max 72rem.
- Left-aligned everywhere. Only empty states center their content.
- Structure is drawn with 1px rules (`line`). Panels are ruled regions on the same black/white,
  not lifted cards: no shadow, no fill difference. Radius stays small and still has hierarchy:
  tag 2px, control 3px, panel 4px, dialog 6px.
- Shadows only on things that float (dialog, toast, drawer), and only in light mode where they
  read; in dark mode floating things get a `line-strong` border instead.
- Shell chrome is the page colour. The header is separated by one rule, not a coloured bar.

```
PLAYER (dark)                                        ADMIN
+---------------------------------------------------+ +---------+---------------------------------+
| ⚑ CoE CTF   หน้าหลัก  การแข่งขัน  คอร์ส   [◐] me  | | ⚑ CoE   | page title             [action] |
|             ‾‾‾‾‾‾‾‾ (2px blue under active)       | |         |---------------------------------|
+---------------------------------------------------+ | ▌แดชบอร์ด| panel title ------------------- |
| page title (display 31px)                         | |  การแข่ง | row                             |
|                                                   | |  ทีม     | row                             |
| ┌ Web ─────────────── 1/3 ┐ ┌ Crypto ─────── 0/2 ┐ | |         |                                 |
| ▌ challenge name    100   │ ▌ challenge     200  │ | | [◐] [≡] |                                 |
| │ solved name   ✓ 50      │ ▌ challenge     300  │ | +---------+---------------------------------+
+---------------------------------------------------+   ▌ = blue bar: you are here / still to do
```

### 3.4 The one bold thing: the blue bar

A short vertical (or, in the top nav, horizontal) 2-3px bar in `accent` means "here" or "still
open". It is the only graphic device and it is used consistently:

1. **Challenge rows**: unsolved challenges carry the bar on their left edge. Solved rows get a
   grey bar and a blue "แก้แล้ว" badge, so the board shows at a glance what is left.
2. **Navigation**: active item in the top nav (bar under), admin sidebar and course outline
   (bar on the left).
3. **Landing schedule**: each event's competition window is a blue bar on a 28-day axis
   (registration is an outlined bar), with a thin `ink` line for "now". Real data, not decoration.

Nothing else is decorated. No glows, no gradients, no glass, no background grids, no blinking cursor.

### 3.5 Motion

- State changes 120ms ease-out (hover, press, toggle). Overlays 180ms (dialog, drawer, toast).
- No page-load orchestration, no entrance animations on sections, no hover lift.
- `prefers-reduced-motion: reduce`: all transitions and animations off.

### 3.6 Thai copy voice

- Plain and direct, neutral register. No ครับ/ค่ะ in interface text; no "ขออภัย".
- Buttons start with a verb and say what happens: ส่งคำตอบ, สร้างทีม, บันทึก, เข้าสู่ระบบ, ลบโจทย์.
- One action keeps one name through the flow: button "ส่งคำตอบ" -> toast "ส่งคำตอบแล้ว".
- Errors say what is wrong and how to fix it: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร",
  "รหัสเข้าร่วมไม่ตรงกับงานนี้ ตรวจสอบกับผู้จัดงาน".
- Empty states invite the next action: "ยังไม่มีโจทย์ในงานนี้ เพิ่มโจทย์จากคลังโจทย์".
- Keep the terms Thai CTF players already use: flag, first blood, hint is "คำใบ้", challenge is
  "โจทย์", scoreboard is "ตารางคะแนน", team is "ทีม", event is "การแข่งขัน".
- Dates: Thai locale with Buddhist year, `th-TH` (26 พ.ย. 2569 14:00). Arabic digits.

## 4. Review of the plan against generic defaults (second pass)

| First idea | Why it is a default | Revision |
|---|---|---|
| Dark panels as `#111` cards on a `#0B0B0B` page | Tinted near-black + lifted cards is the stock AI dark mode. | Page and panels are both true `#000`; regions are drawn by `#2E2E2E` rules. The single grey fill (`#141414`) is reserved for hover/inset, never for containers. |
| One electric blue (`#3B82F6`-ish) for everything, with a soft glow on focus | "Near-black + single neon accent" tell; Tailwind blue-500 is the default blue. | Two deliberate blues: a bright text-safe `#6EA2FF` and a deep `#0B2C86` for large fills. No glow; focus is a solid 2px ring. |
| White text on a mid-blue primary button in dark mode | Mid-blue on black looks muddy and is the SaaS default button. | Bright blue fill with black text in dark (7.1:1). Light mode keeps white on `#1450D8`. |
| Green for correct flag, yellow for warnings | Adds hues the owner excluded and makes status the loudest thing on the page. | Success = blue + check icon + words; warnings are neutral notes with an icon; red only for errors. |
| Category colours kept but re-mapped to blue shades | Shades of one blue are not distinguishable and still read as a colour code. | Icon + name, all ink. |
| Small mono labels for metadata (points, solves, timestamps) | Listed tell; Plex Mono has no Thai. | Mono only for machine strings. Numbers use the display face with tabular figures. |
| Terminal prompt `>` / blinking cursor in the wordmark and hero | Hacker-movie cliche. | Wordmark is a filled Phosphor flag + "CoE CTF". The hero is plain type and the real schedule. |
| Dark-only theme | Long Thai reading on black is tiring for some; owner asked for both. | Light mode is a first-class inversion, default follows the OS, toggle in every shell. |
| A dark band for the landing schedule (the v1 "instrument screen") | Section-colour banding is template chrome. | The schedule sits on the page colour, ruled off above and below. |

## 5. Tokens in code

Tailwind v4 theme in `apps/web/src/app/globals.css`. The `@theme` block declares the light
values; dark values override the same CSS variables under `:root[data-theme="dark"]` and under
`@media (prefers-color-scheme: dark)` when no explicit light choice is set. Use the utilities,
never raw hex: `bg-paper bg-surface bg-raised border-line border-line-strong text-ink text-ink-2
text-accent bg-accent-fill text-on-accent bg-deep text-danger`, `font-display font-sans font-mono`,
`rounded-tag rounded-control rounded-panel rounded-dialog`. Opacity modifiers work (`bg-accent/10`).

**Theme switching.** Cookie `theme` = `light` | `dark` (absent = follow the OS). The root layout
reads it on the server and sets `data-theme` on `<html>`, so the first paint is already right (no
flash). `ThemeToggle` (`components/shells/theme-toggle.tsx`) flips the effective theme, writes the
cookie (1 year) and sets `data-theme` without a reload.

## 6. Components (`apps/web/src/components/ui`)

| Component | Notes |
|---|---|
| `Button` | `variant`: primary (accent fill) / secondary (outline) / ghost / danger (red outline). `size`: sm / md. `loading`. `ButtonLink` for links. |
| `Input`, `Select`, `Textarea` | Native elements, 40px min height (44px touch on mobile), `aria-invalid` styling. |
| `FormField` | Label + hint + error. Wires `id`, `aria-describedby`, `aria-invalid` into its single child. |
| `Badge` | `tone`: neutral (grey outline, metadata) / outline (ink outline, emphasised metadata) / inverse (ink fill) / accent (blue outline: positive state) / strong (blue fill: live, mine) / danger. |
| `CategoryLabel`, `categoryIcon(name)` | Category icon + name. The only way to show a category. |
| `Panel` | Optional `title` + `actions` header separated by a rule. Ruled region, no shadow. |
| `Note` | Inset message: `tone` neutral / ok (blue, success) / fault (red, error) / warn (neutral + warning icon). |
| `Table` | `Table, THead, TBody, Tr, Th, Td`. Horizontal scroll on narrow screens; `numeric` cells right-aligned tabular. |
| `Dialog` | Native `<dialog>` (`showModal`): focus trap, Esc, backdrop for free. |
| `Toast` | `ToastProvider` + `useToast()`, `aria-live="polite"`, 5s auto-dismiss. Tones `ok` (blue bar) / `fault` (red bar) / `neutral`. |
| `Tabs` | WAI-ARIA tabs, arrow-key navigation. |
| `EmptyState` | Title + one sentence + one action. |
| `Pagination` | Link-based (`hrefFor(page)`), works without JS. |

## 7. Shells

- `PublicShell` (`app/(public)/layout.tsx`): header with one bottom rule, footer. Demo: `/`.
- `PlayerShell` (`app/(app)/layout.tsx`, `app/(account)/layout.tsx`): header with nav (blue bar
  under the active item), mobile disclosure menu, user link, theme toggle, sign-out.
- `AdminShell` (`app/(admin)/admin/layout.tsx`): left sidebar ruled off from the content,
  collapses to a 64px icon rail (remembered per browser), off-canvas drawer under 1024px.
  Demo: `/admin` (also the component gallery).

All three carry `ThemeToggle`.

Quality floor every page must keep: works at 360px wide with no horizontal scroll, visible
`:focus-visible` ring (2px `accent`, offset 2px) in both modes, interactive targets >= 40px,
reduced motion respected, AA contrast in both modes.
