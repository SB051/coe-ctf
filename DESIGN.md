# CoE CTF design system

Status: direction B "Solid" (replaces the v2 "console" theme). Owned by the foundation team.
Slice agents read this and use `apps/web/src/components/ui/*` and the three shells; they do not
restyle them. Request changes via the process in CONVENTIONS.md. Source of truth for values:
the Claude Design canvas "CoE CTF — ทิศทางการออกแบบ", pages "Tokens และสเปก" and "ต้นแบบ B".

## 1. Subject, audience, job

- **Subject**: the CTF and learning platform of a Computer Engineering department. The room it
  lives in: a lab at night during a competition, screens on, lights low, people concentrating.
- **Audience**: Thai university and high-school students (mostly on laptops in a lab, often on
  phones while waiting) and the staff who run competitions. Direction B was chosen for newer
  players: progress has to be visible at a glance.
- **Primary jobs**: during a competition, find a challenge, submit a flag and see your rank,
  fast and without ambiguity. Between competitions, work through a course page by page.

Owner direction (firm): black, blue, white only. Red for errors only. Dark is the signature;
light mode is the same system, both first class.

## 2. What we keep from earlier versions

**Phosphor icons**, the **left sidebar for admin**, the type families, the Thai copy voice
(section 3.6), the component APIs, the theme mechanism (cookie + `data-theme`). From v2 the
hairline-only look, true black and the "blue bar" device are gone.

## 3. Plan

### 3.1 Color

Two modes, one set of token names. Neutrals carry a slight navy tint (a blue-black page, not
pure black); blue is the only hue. Every pair below meets AA.

| Token (utility) | Dark | Light | Role |
|---|---|---|---|
| `paper` | `#070B16` | `#F3F6FC` | Page background; input fill. |
| `surface` | `#0F1729` | `#FFFFFF` | Panel, dialog, table, unsolved tile, sidebar. One level only. |
| `raised` | `#18233D` | `#E6ECF7` | Surface-2: selected nav item, hover, chips, icon tiles, toast, avatar. |
| `line` | `#1E2A45` | `#D3DBEA` | Decorative dividers and panel outlines. |
| `line-strong` | `#5A6A8F` | `#7F8BA3` | Input / select / secondary button borders (3.6 / 3.2 : 1, non-text 3:1). |
| `ink` | `#EAF0FF` | `#0A1226` | Text and icons (17.2 : 1). |
| `ink-2` | `#A3B0CA` | `#4D5A74` | Secondary text, hints, table headers (9.0 / 6.4). |
| `accent` | `#6EA6FF` | `#1D4ED8` | Blue text: links, success icon, focus ring (8.0 / 6.2). |
| `accent-fill` | `#1D4ED8` | `#1D4ED8` | Primary button, solved tile, rank 1-3 chip, current page, countdown block. |
| `accent-hover` | `#1A45BE` | `#1A45BE` | `accent-fill` darkened 12% (primary hover). |
| `on-accent` | `#FFFFFF` | `#FFFFFF` | Text on `accent-fill` (6.7). |
| `on-accent-2` | `#E3EBFF` | `#E3EBFF` | Secondary text on `accent-fill` (5.6). |
| `selected` | `#12234A` | `#E0EAFD` | Own-team row, success Note, blue Badge (accent on it 6.3 / 5.5). |
| `deep` | `#1D4ED8` | `#1D4ED8` | Large blue fills with white text (course cover fallback, avatar). |
| `danger` | `#FF7A7A` | `#C42B2B` | Error text and icons. Errors only (7.8 / 5.2). |
| `danger-bg` | `#2B1420` | `#FDEFEF` | Error Note / Badge background (6.8 / 5.0). |
| `danger-fill` | `#B42323` | `#B42323` | Destructive confirm button, white text (6.6). |
| `danger-hover` | `#9E1F1F` | `#9E1F1F` | `danger-fill` hover. |
| `scrim` | `rgba(2,4,10,.72)` | `rgba(10,18,38,.45)` | Behind dialog and drawers (also `dialog::backdrop`). |

Focus ring = `accent`, 2px solid, offset 2px (global `:focus-visible`). Text selection =
`accent-fill` + `on-accent`.

**Status colours.** Success is blue + `CheckCircle` (fill) + words ("แก้แล้ว", "ถูกต้อง ได้รับ
250 คะแนน"), never green. Errors are red text/icon (`WarningCircle`) + words, `role="alert"`.
Warnings are neutral Notes with the `Warning` icon; no yellow.

**Categories are not colour-coded.** A category is an icon + its name (`CategoryLabel`), both
ink: Web Globe, Crypto Key, Pwn Cpu, Reverse BracketsCurly, Forensics Fingerprint, Misc
PuzzlePiece (plus network, osint, stego, hardware; anything else a folder).

### 3.2 Type

- **Display: Bai Jamjuree** 600/700. Page titles, dialog titles and every number that matters
  (scores, ranks, timers, tile points, big stats), wordmark.
- **Text/UI: IBM Plex Sans Thai** 400/500/600.
- **Mono: IBM Plex Mono** 400/500. Only flags, answers, code, file names, join codes.

| Utility | Size / line-height | Spec name | Use |
|---|---|---|---|
| `text-xs` | 12 / 1.6 | xs | Badge |
| `text-sm` | 13 / 1.6 | sm | Hints, field errors, meta, small labels |
| `text-label` | 14 / 1.6 | (14px roles) | Field labels, tabs, notes, table headers, small buttons, panel meta |
| `text-base` | 15 / 1.6 | base | Default UI text (body default), buttons, inputs, table cells |
| `text-md` | 16 / 1.7 | md | Tile title, dialog body, mobile menu rows |
| `text-prose` | 17 / 1.85 | prose | Course reader body |
| `text-lg` | 18 / 1.5 | lg | Panel heading, category name, empty-state title |
| `text-xl` | 20 / 1.5 | xl | Section heading, wordmark |
| `text-2xl` | 24 / 1.3 | d-sm | Countdown in header, tile points |
| `text-3xl` | 30 / 1.3 | d-md | Dialog title, big stats, page title on phones |
| `text-4xl` | 36 / 1.3 | d-lg | Page title, hero on phones |
| `text-5xl` | 56 / 1.3 | d-xl | Landing hero |
| `text-6xl` | 64 / 1.0 | d-proj | Projector rank and score |

Rules: no all-caps, no letter-spacing on Thai, no eyebrow labels; numbers `tabular-nums`;
body measure `max-w-prose`. Headings are `font-semibold` text face up to `text-xl`; from
`text-2xl` up use `font-display font-bold`.

### 3.3 Layout

- 4px grid (Tailwind spacing). Page padding 16px phones, 40px from `md` (`px-4 md:px-10`).
- Containers: public and player `max-w-7xl` (1280px), admin content `max-w-[75rem]` (1200px).
- Page header: `h1` `font-display text-3xl sm:text-4xl font-bold`, optional one-line
  `text-ink-2` subtitle, actions right (`AdminPageHeader` does this in admin). Sections below
  use `text-xl font-semibold` headings; gap between blocks 24-28px.
- Radius hierarchy: `rounded-tag` 6 (badge) · `rounded-lg` 8 (chips, logo mark, rank chip,
  desktop nav pill) · `rounded-control` 10 (button, input, tile, note, nav row) · `rounded-xl` 12
  (toast, countdown) · `rounded-panel` 16 (panel, card, table, dialog) · `rounded-full` (filter tabs).
- Surfaces are one level deep: page (`paper`) → card (`surface` + `line` border). Never a Panel
  inside a Panel; divide inside with `border-t border-line` rows. No shadows, no glows, no gradients.
- Shell chrome sits on `paper` with one `line` rule; the admin sidebar is `surface`.

```
PLAYER                                                  ADMIN
+------------------------------------------------------+ +-----------+-----------------------------+
| [■] CoE CTF  (หน้าหลัก| การแข่งขัน  คอร์ส  ตาราง)  ⚙ [◐] [ภ ภูมิ] [⇥] | | [■] CoE CTF ผู้ดูแล | [≡]              [◐] [ว] |
+------------------------------------------------------+ | ▓แดชบอร์ด▓ |-----------------------------|
| สวัสดี ภูมิ (display 36)                               | | ───────── | แดชบอร์ด (display 36) [+สร้าง] |
| ┌ card (surface, 16px) ───────────────────────────┐  | | การแข่งขัน | ┌ stat ┐ ┌ stat ┐ ┌ stat ┐     |
| │ [กำลังแข่ง] 7 ธ.ค. · รอบชิงชนะเลิศ  02:14:37 · 7 · 800 │  | | ทีม       | └──────┘ └──────┘ └──────┘     |
| └─────────────────────────────────────────────────┘  | | ↩ ผู้เล่น ⇤ ย่อแถบ |                       |
+------------------------------------------------------+ +-----------+-----------------------------+
```

### 3.4 The bold thing: solid blocks

Challenges are equal-size tiles (`rounded-control`, 92px tall, 76px on phones, gap 10px, padding
10x16) in a grid beside a 196px category label column (stacked on phones). **Unsolved** = `bg-surface border-line text-ink`, meta in `ink-2`.
**Solved** = `bg-accent-fill border-accent-fill text-on-accent`, meta in `on-accent-2`, a
`CheckCircle` and the words "แก้แล้ว" in its accessible name. A per-category progress strip of
20x4px segments (`accent-fill` solved, `line` not) sits by the category name. The whole board's
progress reads as blue filling in. Keep blue for state; selection elsewhere is `raised`
(nav) or ink-inverted (tabs), not blue, so the board stays calm in a dark room.

### 3.5 Motion

- `ease-snap` = `cubic-bezier(0.2, 0, 0, 1)`. `duration-120`: hover, press, tab change, tile
  fill. `duration-160`: dialog fade + 8px rise, drawer, sidebar collapse. 240ms: toast enter.
- Nothing loops, pulses or glows; the countdown changes digits without animation. Spinner
  (`animate-spin`) only in loading buttons.
- `prefers-reduced-motion: reduce`: all transitions and animations off (globals.css).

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

## 4. Review of the plan against generic defaults

| First idea | Why it is a default | Revision |
|---|---|---|
| Grey cards on a near-black page with a neon accent | Stock AI dark mode. | Navy-tinted blacks with one deliberate blue; cards are a single level with 1px `line` borders, no shadow or glow. |
| Green for correct flag, yellow for warnings | Adds hues the owner excluded. | Success = blue fill/icon + words; warnings are neutral notes with an icon; red only for errors. |
| Blue for every selected thing | Blue loses meaning on a board that fills with blue. | Selected nav = `raised`; selected tab = ink-inverted pill; blue is reserved for solved/primary/current page. |
| Category colours | Not distinguishable for everyone, adds hues. | Icon + name, all ink. |
| Mono labels for metadata | Plex Mono has no Thai; hacker cliche. | Mono only for machine strings; numbers use Bai Jamjuree with tabular figures. |
| Dark-only | Long Thai reading on dark is tiring for some. | Light mode is first class; default follows the OS; toggle in every shell. |

## 5. Tokens in code

Tailwind v4 theme in `apps/web/src/app/globals.css`. The `@theme` block declares the light
values; dark values override the same CSS variables under `:root[data-theme="dark"]` and under
`@media (prefers-color-scheme: dark)` when no explicit light choice is set (keep both blocks in
sync). Use the utilities, never raw hex: `bg-paper bg-surface bg-raised border-line
border-line-strong text-ink text-ink-2 text-accent bg-accent-fill hover:bg-accent-hover
text-on-accent text-on-accent-2 bg-selected bg-deep text-danger bg-danger-bg bg-danger-fill
bg-scrim`, `font-display font-sans font-mono`, `rounded-tag rounded-control rounded-panel
rounded-dialog` (+ Tailwind `rounded-lg rounded-xl rounded-full`), `text-label text-md
text-prose`, `ease-snap duration-120 duration-160`. Opacity modifiers work (`bg-accent/10`).

`cn()` (`lib/cn.ts`) only joins strings; it does not resolve conflicts. Do not pass a class that
fights a component's own class for the same property (two heights, two paddings, `hidden` vs
`flex`); wrap the component instead.

**Theme switching.** Cookie `theme` = `light` | `dark` (absent = follow the OS). The root layout
reads it on the server and sets `data-theme` on `<html>`, so the first paint is already right (no
flash). `ThemeToggle` (`components/shells/theme-toggle.tsx`) flips the effective theme, writes the
cookie (1 year) and sets `data-theme` without a reload.

## 6. Components (`apps/web/src/components/ui`)

| Component | Notes |
|---|---|
| `Button` | `variant`: primary (`accent-fill`) / secondary (`line-strong` outline, hover `raised`) / ghost / danger (`danger-fill`, destructive confirm only). `size`: md 44px, 15px / sm 40px, 14px. Radius 10, weight 600, gap 8. `loading` = disabled + `aria-busy` + spinner; say "กำลัง…" in the label. Icon-only: square + `aria-label`. `ButtonLink` for links. |
| `Input`, `Select`, `Textarea` | 44px everywhere, `paper` fill, `line-strong` border, radius 10, px 14. Add `font-mono` only for flags, answers and codes. |
| `FormField` | Label 14/600 above, hint 13 `ink-2` (stays when there is an error), error 13 red with `WarningCircle`, `role="alert"`. Wires `id`, `aria-describedby`, `aria-invalid` into its child. |
| `Badge` | 24px, radius 6, 12/600. `tone`: neutral (`line-strong` outline, `ink-2`: upcoming / ended / draft) / outline (same, `ink` text) / inverse / accent ("blue": `selected` + `accent`: open, registered, published) / strong ("solid": `accent-fill`: live, first blood on your team) / danger (`danger-bg` + `danger`). |
| `CategoryLabel`, `categoryIcon(name)` | Icon (16 in tables, 22 on the board) + name. The only way to show a category. |
| `Panel` | `surface`, `line` border, radius 16, padding 24 (20 phones). Title `text-lg` 600 + `text-label` meta. `flush` = no body padding, header ruled off, corners clipped (wrap tables in it). |
| `Note` | Radius 10, 12x14 padding, icon 20, 14/1.7. `tone` neutral (surface + line, Info) / ok (`selected` + `accent` border, CheckCircle fill) / fault (`danger-bg`, red text) / warn (`line-strong` border, Warning icon in ink). Optional bold title: `<strong className="block font-semibold">`. |
| `Table` | Borderless; lives in `Panel flush`. Header 48px 14/500 `ink-2`; rows >= 56px with `border-t line`; `numeric` cells right-aligned tabular. Scores/ranks in `font-display font-bold`. Ranks 1-3: 32px `rounded-lg bg-accent-fill text-on-accent` chip. Own team: `<Tr className="bg-selected">` + badge "ทีมของคุณ". On phones drop secondary columns rather than scroll. |
| `Dialog` | Native `<dialog>`. `surface`, `line` border, radius 16, padding 28 (20 phones), max 640px; bottom sheet under 640px (full width, top corners only, max 92dvh, scrolls). Title display 24/30. X is 44px. Actions right, confirm last. `role="alertdialog"` for destructive confirms. Fade + 8px rise. |
| `Toast` | `ToastProvider` + `useToast()`. `raised`, `line-strong` border, radius 12, min 52px, icon 22, close 40px. Bottom-right 24px; full width with 16px inset on phones. Confirmations only; errors that need action stay inline as a Note. |
| `Tabs` | WAI-ARIA tabs. Pills h40 (44 on phones), px 16, `rounded-full`, 14/500, wrap. Selected = `bg-ink text-paper`; others `border-line text-ink-2`. Put counts in the label with `tabular-nums`. |
| `EmptyState` | Centered: 64px `raised` icon tile (radius 16, icon 32 `ink-2`, `icon` prop, default Tray), title 18/600, body `ink-2` max 360px, one action. |
| `Pagination` | Link-based (`hrefFor(page)`). 44px squares, radius 10, 15/600 tabular; current `accent-fill` + `aria-current`; others `line` border. Pair with "แสดง 1–20 จาก 134 รายการ" on the left in tables. |

## 7. Shells

- `PublicShell` (`app/(public)/layout.tsx`): 68px header on `paper` with one `line` rule:
  wordmark, plain nav links (md+), theme toggle, เข้าสู่ระบบ (secondary) + สมัครสมาชิก (primary);
  phones show one primary เข้าสู่ระบบ. Footer ruled off, `text-label ink-2`.
- `PlayerShell` (`app/(app)/layout.tsx`, `app/(account)/layout.tsx`): 68px sticky header; at lg+
  the nav is a pill group (`rounded-xl bg-surface p-1`, items `rounded-lg h-10`, current item
  `bg-raised font-semibold`), then จัดการระบบ (admins), theme toggle (44px bordered), profile
  chip (initial in a 32px `raised` square + name), sign-out icon. Below lg: bordered menu
  button opens a right drawer (300px, `scrim`, 52px rows with icons, Esc closes).
- `AdminShell` (`app/(admin)/admin/layout.tsx`): `surface` sidebar 248px with the wordmark +
  "ผู้ดูแล" badge, nav rows 44px (current `bg-raised font-semibold`, others `ink-2`), groups
  split by a rule, then กลับไปหน้าผู้เล่น, ออกจากระบบ, ย่อแถบ. Collapses to a 72px icon rail
  (remembered per browser); off-canvas drawer under 1024px. 64px content header with menu
  button (phones), theme toggle and user initial. `AdminPageHeader` = page title pattern.
  Demo: `/admin` (also the component gallery).

All three carry `ThemeToggle`.

Quality floor every page must keep: works at 360px wide with no horizontal scroll, visible
`:focus-visible` ring (2px `accent`, offset 2px) in both modes, interactive targets >= 40px
(44px on phones; inputs 44 everywhere), reduced motion respected, AA contrast in both modes.
