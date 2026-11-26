# CoE CTF design system

Status: v1 foundation. Owned by the foundation team. Slice agents read this and use
`apps/web/src/components/ui/*` and the three shells; they do not restyle them. Request changes
via the process in CONVENTIONS.md.

## 1. Subject, audience, job

- **Subject**: the CTF and learning platform of a Computer Engineering department. Its world is
  the electronics lab bench: oscilloscopes, logic analyzers, PCB silkscreen, patch panels.
- **Audience**: Thai university and high-school students (mostly on laptops in a lab, often on
  phones while waiting) and the staff who run competitions.
- **Primary jobs**: during a competition, find a challenge, submit a flag and see your rank,
  fast and without ambiguity. Between competitions, work through a course page by page.

Client direction: more futuristic and technical than the current site, but not AI slop.
"Futuristic" here means a precise instrument, not a hacker movie.

## 2. What the current site looks like (and what we keep)

Legacy UI (Flask + Tailwind 4 + daisyUI): warm grey sidebar `#F3EFEE`, grey-blue active pill
`#B6C0CF`, Noto Sans Thai, Phosphor icons, default daisyUI cards. It reads as a generic admin
template. We keep **Phosphor icons** (continuity for returning users) and the **left sidebar for
admin**. Everything else is replaced.

## 3. Plan (first pass)

### Color

| Token | Hex | Role |
|---|---|---|
| `bezel` | `#1E2630` | Instrument chrome: top bars, admin sidebar. Slate-blue, visibly not black. |
| `bezel-2` | `#2B3541` | Raised/hover surface on chrome. |
| `paper` | `#EEF1F0` | Workspace background. Cool grey-green of an instrument face. |
| `surface` | `#FBFCFC` | Panels, inputs, tables. |
| `ink` | `#1B2733` | Text, focus outline on light surfaces. |
| `signal` | `#F5C400` | Channel-1 yellow. Primary action fill, the trace, focus on chrome. Text on it is always `ink`. |

Supporting tokens: `ink-2 #4A5866` (secondary text, 6.4:1 on paper), `line #C9D1D3` (hairlines),
`line-strong #9AA6AB`, `ch2 #0A7A86` cyan, `ch3 #C2307F` magenta, `ch4 #3463CF` blue (oscilloscope
channels 2-4: used ONLY to tell data series and challenge categories apart), `ok #1C7F4E`,
`fault #C1352A`, `warn-ink #8A6A00` (yellow is unreadable as text on light; use this for warning text).

Channel colors are assigned to categories by stable order (`categoryChannel(index)`), so "Web" is
the same color on the challenge board, the scoreboard legend and the admin table.

### Type

- **Display: Bai Jamjuree** 600/700 (Cadson Demak, Thai + Latin). Squared, engineered terminals:
  reads as technical without the esports look. Headings, wordmark, big numbers.
- **Text/UI: IBM Plex Sans Thai** 400/500/600. IBM's engineering lineage, excellent Thai
  shaping and loops, pairs with Plex Mono.
- **Mono: IBM Plex Mono** 400/500. Only for strings a machine reads: flags, answers, code,
  object keys, event join codes. Never for labels, nav or headings.

Scale (major third, 16px base). Thai needs taller lines than Latin.

| Token | Size / line-height | Use |
|---|---|---|
| `text-xs` | 12.8 / 1.6 | table meta, badges |
| `text-sm` | 14 / 1.65 | secondary UI, table cells |
| `text-base` | 16 / 1.75 | body, inputs |
| `text-lg` | 20 / 1.5 | panel titles |
| `text-xl` | 25 / 1.35 | page titles (Bai Jamjuree 600) |
| `text-2xl` | 31 / 1.3 | section display |
| `text-3xl` | 39 / 1.2 | hero |
| `text-4xl` | 49 / 1.15 | hero on wide screens, scoreboard rank |

Rules: no all-caps anywhere (Thai has no case; Latin labels use sentence case); never
letter-space Thai; scores, timers and ranks use `tabular-nums`; body measure max ~70 Thai
characters (`max-w-prose` = 40rem).

### Layout

- 4px spacing grid. Page gutters 16px mobile, 24px tablet, 32px desktop. Content max 72rem.
- Left-aligned everywhere. Only empty states center their content.
- Hierarchy through radius, not one radius for all: tag 2px, control 4px, panel 6px, dialog 10px.
- Depth through 1px borders. Shadows only on things that float (dialog, toast, drawer).

```
PUBLIC                                   PLAYER                                   ADMIN
+--------------------------------------+ +--------------------------------------+ +-----+--------------------------------+
| bezel: CoE CTF   งานแข่ง คอร์ส  [เข้าสู่ระบบ] | | bezel: CoE CTF  การแข่งขัน คอร์ส อันดับ  [me]| |bezel| page title          [action] |
+--------------------------------------+ +--------------------------------------+ | nav +--------------------------------+
| headline (left, 2 lines)             | | page title                            | | ▔▔╗ | panel ----------------------+  |
| ┌ channel 1: event A  ▁▁▔▔▔▔▔▔▁▁▁    | | +----------------+ +-----------------+| |     | table                        |  |
| ├ channel 2: event B  ▁▁▁▁▔▔▔▔▔▔▁    | | | panel          | | panel           || | [≡] |                              |  |
| └ now ------------------|            | | +----------------+ +-----------------+| |     +------------------------------+  |
| short body + primary button          | |                                       | | rail collapses to 64px icons         |
+--------------------------------------+ +--------------------------------------+ +-----+--------------------------------+
```

### The one bold thing: the trace

A 2px logic-level line in `signal` yellow: low, a sharp rising edge, high, falling edge.

1. **Public hero**: the event calendar drawn as logic-analyzer channels. Each event is a channel;
   the line is high while registration is open (thin) and while the competition runs (thick).
   A vertical "now" cursor crosses all channels. It is real data, not decoration.
2. **Active navigation**: the active item shows a short high step on its leading edge instead of a
   filled pill.

Nothing else is decorated. No background grids, no glows, no gradients, no glass.

### Motion

- State changes 120ms ease-out (hover, press, toggle). Overlays 180ms (dialog, drawer, toast).
- One orchestrated moment only: the hero traces draw left to right once on load (900ms).
- No entrance animations on sections, no hover lift on panels.
- `prefers-reduced-motion: reduce`: all transitions off; traces render fully drawn.

### Thai copy voice

- Plain and direct, neutral register. No ครับ/ค่ะ in interface text; no "ขออภัย".
- Buttons start with a verb and say what happens: ส่งคำตอบ, สร้างทีม, บันทึก, เข้าสู่ระบบ, ลบโจทย์.
- One action keeps one name through the flow: button "ส่งคำตอบ" -> toast "ส่งคำตอบแล้ว".
- Errors say what is wrong and how to fix it: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร",
  "รหัสเข้าร่วมไม่ตรงกับงานนี้ ตรวจสอบกับผู้จัดงาน".
- Empty states invite the next action: "ยังไม่มีโจทย์ในงานนี้ เพิ่มโจทย์จากคลังโจทย์".
- Keep the terms Thai CTF players already use: flag, first blood, hint is "คำใบ้", challenge is
  "โจทย์", scoreboard is "ตารางคะแนน", team is "ทีม", event is "การแข่งขัน".
- Dates: Thai locale with Buddhist year, `th-TH` (26 พ.ย. 2569 14:00). Arabic digits.

## 4. Critique of the plan against generic defaults (second pass)

| First idea | Why it is a default | Revision |
|---|---|---|
| Whole app dark slate with yellow accent | "Near-black + one bright accent" is the generic tech look, and long Thai reading on dark is tiring. | Light `paper` workspace; dark is only chrome (`bezel`), like an instrument's housing around its screen. |
| Chakra Petch for headings | The go-to "cyber" Thai face, used by half the gaming/esports sites in Thailand. | Bai Jamjuree: still engineered, calmer, better at long Thai headings. |
| Faint grid / blueprint background | Tech wallpaper that says nothing about the content. | Cut. Flat `paper`. The trace is the only graphic. |
| Mono for small labels and nav | Listed tell; also Plex Mono has no Thai, labels would fall back badly. | Mono only for machine strings (flags, codes, keys). |
| Challenges as a grid of identical rounded cards | SaaS card kit. | Guidance for slices: rows grouped by category, channel-color stripe on the left, state as a badge. Panels are for grouping, not for every item. |
| Numbered 01/02/03 section markers on the landing | Only valid for real sequences. | Numbers only where content is a sequence: course pages, scoreboard rank. |
| Chamfered corner on every panel to look "hardware" | Decoration. Remove one accessory. | Cut. |
| Category colors picked per page | Inconsistent and unreadable as a code. | Fixed channel mapping shared by every view. |

Checks (computed WCAG ratios): signal fill with ink text 9.2:1; ink on paper 13.3:1; ink-2 on paper 6.4:1;
signal on bezel 9.3:1 (focus ring on chrome); every channel and status color is >= 4.5:1 on surface. Yellow is never used as text on light surfaces.

## 5. Tokens in code

Tailwind v4 CSS-first theme in `apps/web/src/app/globals.css` (`@theme`). Use the utilities, never
raw hex: `bg-paper bg-surface bg-bezel bg-bezel-2 text-ink text-ink-2 border-line bg-signal
text-ch2 bg-ch3/10 text-ok text-fault text-warn-ink`, `font-display font-sans font-mono`,
`rounded-tag rounded-control rounded-panel rounded-dialog`.

## 6. Components (`apps/web/src/components/ui`)

| Component | Notes |
|---|---|
| `Button` | `variant`: primary (signal fill) / secondary (outline) / ghost / danger. `size`: sm / md. `loading`. Renders `<a>` when given `href`. |
| `Input`, `Select`, `Textarea` | Native elements, 40px min height (44px touch on mobile), `aria-invalid` styling. |
| `FormField` | Label + hint + error. Wires `id`, `aria-describedby`, `aria-invalid` into its single child. |
| `Badge` | `tone`: neutral / signal / ok / fault / warn / ch2 / ch3 / ch4. Rectangular 2px tag like a silkscreen label. |
| `Panel` | Optional `title` + `actions` header separated by a rule. Not a card: no shadow. |
| `Table` | `Table, THead, TBody, Tr, Th, Td`. Horizontal scroll on narrow screens; `numeric` cells right-aligned tabular. |
| `Dialog` | Native `<dialog>` (`showModal`): focus trap, Esc, backdrop for free. |
| `Toast` | `ToastProvider` + `useToast()`, `aria-live="polite"`, 5s auto-dismiss. |
| `Tabs` | WAI-ARIA tabs, arrow-key navigation. |
| `EmptyState` | Title + one sentence + one action. |
| `Pagination` | Link-based (`hrefFor(page)`), works without JS. |
| `Trace` | The signature logic-level line. Use only in the places listed in section 3. |

## 7. Shells

- `PublicShell` (`app/(public)/layout.tsx`): bezel top bar, footer. Demo: `/`.
- `PlayerShell` (`app/(app)/layout.tsx`): bezel top bar with nav, mobile disclosure menu, user
  menu with sign-out. Requires a session. Demo: `/home`.
- `AdminShell` (`app/(admin)/admin/layout.tsx`): left sidebar, collapses to a 64px icon rail
  (remembered per browser), off-canvas drawer under 1024px. Requires role `admin`. Demo: `/admin`
  (also the component gallery).

Quality floor every page must keep: works at 360px wide, visible `:focus-visible` outline
(ink on light, signal on chrome), all interactive targets >= 40px, reduced motion respected.
