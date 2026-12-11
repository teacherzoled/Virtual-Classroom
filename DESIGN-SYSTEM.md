# Mr. EdLo's Virtual Classroom

One calm, readable look for edlovirtualclassroom.com: Mr. EdLo's classes (Standard 5 and Standard 6, Howard Smith Nazarene School, Belize), open from home. It is built for children aged 10 to 12 who read in English, Spanish and Kriol, and it is meant to grow into a platform beyond one class.

Decided by Edwin in December 2026 after comparing 20 education sites, three page mockups and several rounds of icon, logo and font options. The approved page is mockup **A1** on the canvas "Standard 5 page mockups".

## Principles

1. **One look.** No themes, no theme buttons, no light/dark switch. Every page uses these tokens.
2. **Text first.** Dark text on white or pale blue; never faint grey text. Body text is 16px or larger.
3. **One place for personality.** The navy header with small stars, the logo and Balam carry the character. Everything below the header is calm: white cards on a pale blue page.
4. **Objects you can name.** Pictures are flat drawings of real objects (a microscope, an abacus), never glowing orbs, orbit rings or constellation drawings.
5. **Say it once, briefly.** One greeting line, one line per card. No repeated headings or welcome boxes.

## Colour

The palette is navy, white and pale blue, with aqua for anything you can press, and one colour per subject.

| Use | Token | Value |
| --- | --- | --- |
| Header and footer | `navy-900` | #0f2a52 |
| Page | `page` | #eef5fc |
| Cards | `card` | #ffffff |
| Text | `ink` / `ink-soft` | #15233a / #3f4b5e |
| Buttons and links | `aqua-700` (hover `aqua-800`) | #0b7285 |
| Accents on navy, logo book | `aqua-300` | #5fc6d6 |
| Stars, logo star | `gold-300` | #ffd25a |
| Class tool tiles | `aqua-100` | #e2f1f4 |

Each subject has a strong colour (card border, Open tab, title) and a tint (icon tile). White text on every strong subject colour passes 4.5:1.

Rules:
- `aqua-700` is for light grounds only. On `navy-900` use `on-navy` white or `aqua-300`.
- Text never uses `gold-300`, a tint or `line`.
- On navy, text is `on-navy` (headings, links) or `on-navy-soft` (greeting, footer).

## Type

| Role | Font | Where |
| --- | --- | --- |
| Headings | **Lexend** 500 and 700 | Page title, section titles, card titles, logo name |
| Everything else | **Andika** 400 and 700 | Body text, buttons, labels, greeting, footer |

Both are free on Google Fonts:

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Lexend:wght@500;700&family=Andika:wght@400;700&display=swap" rel="stylesheet">
```

Why these two: Lexend is made for easy reading and friendly in headings. Andika was made for children learning to read: plain zero (0, never Ø), children's a and g, and a capital I that cannot be mistaken for l or 1. That matters on a site that is mostly maths.

Sizes come from the type styles: `page-title` 44px (36px on screens up to 600px wide), `card-title` 26px, `section-title` 22px, `tool-title` 17px, `greeting` 19px, `body` 16px, `small` 14px (the smallest anywhere). Retired fonts: Fredoka One, Nunito, Inter, Lilita One, Comic Neue, Atkinson Hyperlegible.

## Layout

- Page wrapper: `max-width: 1400px`, side padding `max(1rem, 4vw)` (never inches).
- Cards never narrower than 260px: `flex: 0 1 260px`, or `grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr))`.
- Header: navy strip with sparse white stars (no moon, no clouds, no glow). Logo and site name on the left; links on the right with Phosphor icons; the page title (44px, 36px on phones) and one greeting line with Balam below. Keep the header short: 24px above the page title, 32px below the greeting line (Edwin, 11 December 2026). On screens 600px wide or less the header links stay on one row: "All classes" and "Log out" show their icon only (with `aria-label`, 44px tap target), and the dashboard or Log in pill keeps its text; on phones the dashboard pill says only "My dashboard" (the pupil's name shows from 601px up).
- Class cards (home page, approved by Edwin 11 December 2026): the subject card in `navy-900`, no icon tile; the title reads "Standard" with the class number beside it on the same line, Lexend Bold 64px, so the number appears once. A closed or other class's card uses the Coming-soon look, with a short note chip (`soon-badge`, `ink-soft`, 14px bold, Phosphor icon).
- Subject pages (Standard 5 Science, approved by Edwin 11 December 2026): pill tabs with Phosphor icons (selected tab filled `aqua-700`). Cards are a list, one per row: white card with a soft shadow; a solid subject-colour block on the left holding the Fluent picture in a white circle; week and outcome, title (Lexend Bold, `ink`), one-line description and chips in the middle; a subject-colour "Open ›" button on the right. Not written yet = "Coming soon", written but not released = "Opens later": faded card, dashed edge, grey block and grey button. Every card in a subject uses the subject's colour; quizzes and tests are told apart by their chips, not by colour. On phones the block narrows and the button sits under the text. Card pictures come from `/assets/icons/topics/` (Fluent Emoji Flat, named as in Fluent, e.g. `microscope.svg`).
- Below: `page` background, a section title, then cards. Footer: navy, one line.
- Everything stacks to one column on phones; tap targets are at least 44px.

## Iconography

**Pictures: Fluent Emoji Flat** (Microsoft, MIT licence), always on a rounded tile.

Subject cards: 72px tile in the subject tint, 48px picture, radius `radius-tile`.

| Subject | File | Strong colour | Tile |
| --- | --- | --- | --- |
| Science | `subject-science.svg` (Microscope) | `science` | `science-tint` |
| Mathematics | `subject-maths.svg` (Abacus) | `maths` | `maths-tint` |
| Computer Science | `subject-computing.svg` (Laptop) | `computing` | `computing-tint` |
| Spanish | `subject-spanish.svg` (Globe showing the Americas) | `spanish` | `spanish-tint` |
| Scriptures | `subject-scripture.svg` (Open book) | `scripture` | `scripture-tint` |
| Physical Education | `subject-pe.svg` (Soccer ball) | `pe` | `pe-tint` |

Class tools: 56px tile in `aqua-100`, 38px picture, radius `radius-card`.

| Tool | File |
| --- | --- |
| Review lessons | `tool-review.svg` (Books) |
| Weekly materials | `tool-weekly.svg` (Spiral calendar) |
| Activities | `tool-activities.svg` (Puzzle piece) |
| Worksheets | `tool-worksheets.svg` (Memo with pencil) |
| Submit work | `tool-submit.svg` (Outbox tray) |
| Google Classroom | `tool-gclass.svg` (School building) |
| Student portfolios | `tool-portfolio.svg` (Open folder) |

New site pictures come from Fluent Emoji Flat (about 3,100 objects) so they match. Coming-soon cards show their tile at 55% opacity.

**Links to other websites (Edwin, 11 December 2026):** a card that opens another website shows that site's own logo instead of a Fluent picture, so pupils know where it goes. Logos live in `/assets/icons/sites/`, named after the site (`code-org.png`, `google-classroom.png`), sit in the same white circle and are never stretched (`object-fit: contain`). Such a card keeps its "Opens in a new tab" chip.

**Buttons and menus: Phosphor Bold**, 20px, in `aqua-700` on light grounds and white on navy. Load it from the pinned package, then use classes:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.2/src/bold/style.css">
<i class="ph-bold ph-house" aria-hidden="true"></i>
```

| Meaning | Class | SVG in this system |
| --- | --- | --- |
| Home | `ph-bold ph-house` | `ph-house.svg` |
| Back | `ph-bold ph-arrow-left` | `ph-arrow-left.svg` |
| All classes | `ph-bold ph-squares-four` | `ph-squares-four.svg` |
| My dashboard | `ph-bold ph-user-circle` | `ph-user-circle.svg` |
| Log in | `ph-bold ph-sign-in` | `ph-sign-in.svg` |
| Log out | `ph-bold ph-sign-out` | `ph-sign-out.svg` |
| Print | `ph-bold ph-printer` | `ph-printer.svg` |
| Download | `ph-bold ph-download-simple` | `ph-download-simple.svg` |
| Search | `ph-bold ph-magnifying-glass` | `ph-magnifying-glass.svg` |
| Done | `ph-bold ph-check-circle` | `ph-check-circle.svg` |

An icon is never the only label: a menu icon sits beside a word, and an icon-only button gets `aria-label`.

Lesson pictures inside weekly lesson packs are not part of this library; they are built with each pack.

## Logo

The moon reader: a figure whose head is a white moon and whose body is an open aqua book, with a gold star, on a navy tile. It says "a child learning, under the night sky of the header".

| File | Use |
| --- | --- |
| `logo-mark.svg` | Colour logo on its navy tile. Header (44px), cards, documents. |
| `logo-mark-small.svg` | Simpler drawing for 16 to 32px: browser tab. |
| `logo-horizontal.svg` / `.png` | Logo and name on white or light grounds. |
| `logo-horizontal-on-navy.svg` / `.png` | Logo and name in white, on navy or dark grounds. |
| `logo-mark-white.svg` | One colour, white, no tile: photos, dark prints. |
| `logo-mark-navy.svg` | One colour, navy, no tile: black-and-white handouts (eco print). |
| `favicon-16/32/48.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` | Browser tab, phone home screen, installable app. |

On the navy header the tile is the same colour as the header and blends in; that is intended. Keep clear space of a quarter of the logo's height. Never stretch it, recolour it, or make the book `aqua-700` (too faint on navy). The name beside it is Lexend Bold "Mr. EdLo's" and Andika Bold "Virtual Classroom".

## Balam

Balam the jaguar, Belize's national animal, is the mascot. One Balam per page, 52px, beside the greeting line in the header. Outlines and spots in `navy-900`, bandana and eyes in `aqua-700`, coat `balam-coat`. He may wave and show one short greeting bubble (`aqua-700` with white text: "Welcome!", "¡Bienvenidos!", "Gud day!"), but he never jumps out over the logo or grows past 56px. Under `prefers-reduced-motion` he stays still. File: `balam.svg`. On the site (`/vc-mascot.js`, 11 December 2026): he waves gently once every 12 seconds and the bubble's greeting changes with each wave (Welcome! → ¡Bienvenidos! → Gud day! → Come in!); the bubble sits between Balam and the greeting line with its tail pointing at him, and is left out on screens 600px wide or less; under reduced motion the bubble keeps "Welcome!".

## Voice

Short, warm and direct, written to a ten-year-old: "Pick a subject to start." Use the pupil's first name in the greeting. Card text is one sentence. Spanish and Kriol greetings are welcome in Balam's bubble.

## Do not

- Theme buttons, four themes, or `localStorage` theme switching.
- Glows, orbit rings, constellation icons, twinkling animations, clouds, a big moon.
- Emoji characters in the interface (use the Fluent files).
- Grey text lighter than `ink-muted`, or text under 14px.
- More than one decorative element competing in a section.

The brief for applying this system to the website is below.

---

# Applying this system to edlovirtualclassroom.com

A brief for Claude Code working in the repository `teacherzoled/Virtual-Classroom` (GitHub Pages, live at edlovirtualclassroom.com). Edwin works in VS Code with the Claude Code extension, which also makes the commits; he reviews and approves each step before it is committed. The first half of this file is the source of every value. The files in `assets/` go into the repo at the same paths (`/assets/logo/`, `/assets/icons/...`, `/assets/mascot/`).

## What is there now (counted 11 December 2026)

| Item | Count |
| --- | --- |
| HTML pages in the repo | 101 |
| Pages with the four theme blocks (`body.theme-night`, `-sunny`, `-cloudy`, `-nature`) pasted inline | 64 |
| Pages with the theme bar (`.theme-bar`, `.theme-btn`) | 65 |
| Pages saving the theme in `localStorage` key `vc-theme` (one page uses `sc-theme`) | 58 |
| Pages linking `vc-theme.css` (the file says 16; the real number is 0) | 0 |
| Pages loading `edlo-utils.js` | 45 |
| Pages using `vc-icons.js`, `vc-mascot.js`, `vc-constellation.css` (the hubs) | 3 |
| Pages using the old favicon from postimg.cc | 81 |
| Fonts loaded: Fredoka One and Nunito (67 pages), Inter (16), Lilita One (13), Comic Neue (4) | |

## Rules for this work

1. **Visual only.** Do not change how lessons, quizzes, assessments, saving or login work. Follow the standing rules in `PROJECT-DOCS.md` (server-side saving of pupils' answers, the `edlo-utils.js?v=` version tag, blur-after-answer, per-page PDF names).
2. **Plan first, small reversible steps**, one page group at a time; show Edwin the result at 375px and 1280px wide before moving on.
3. **One source.** All values come from one new shared stylesheet; pages stop carrying their own copies of colours and fonts.
4. **Update `PROJECT-DOCS.md`** at the end of every session (its standing rule).

## Steps

1. **Assets.** Copy from this kit into the repo:
   - `/assets/logo/`: every file in the Logos group.
   - `/assets/icons/subjects/` and `/assets/icons/tools/`: the Subject icons and Class tool icons groups.
   - `/assets/mascot/balam.svg`.
2. **Shared stylesheet `/vc-site.css`.** Write the tokens as CSS custom properties (`--navy-900`, `--page`, `--aqua-700`, `--science`, `--science-tint`...), then the pieces: page wrapper, header strip with stars, logo block, nav links, page title and greeting, section title, subject card (open and coming soon), icon tiles, tool card, button, footer. Match the component previews in this system exactly.
3. **Pilot: `standard5/index.html`.** Rebuild it to match mockup A1: the new head (fonts, favicon, `vc-site.css`, Phosphor), header, subject cards and class tools. Remove its theme blocks, theme bar and `vc-theme` script. Edwin approves before anything else changes.
4. **Hubs:** `index.html` and `standard6/index.html`, the same way.
5. **Balam:** update `vc-mascot.js` to the new colours (outline and spots #0f2a52, bandana and eyes #0b7285), 52px, beside the greeting. Remove the 12-second logo flip and the jump-out. Keep the greeting rotation and the reduced-motion rule.
6. **Every other page, in groups** (subject pages, then lesson and practice pages, then assessments): swap the `<head>` font and favicon lines, link `vc-site.css`, delete the inline theme blocks, the theme bar and the theme script, and map old colour variables to the new tokens. Check each group at both widths.
7. **Retire** `vc-icons.js`, `vc-constellation.css` and the unused `vc-theme.css` once no page references them (search first, then delete in one commit).
8. **Favicon lines** for every page `<head>`:

```html
<link rel="icon" href="/assets/logo/logo-mark-small.svg" type="image/svg+xml">
<link rel="icon" href="/assets/logo/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/assets/logo/apple-touch-icon.png">
```

## Done means

- No page has a theme button, theme CSS block or `vc-theme` storage.
- Every page loads Lexend and Andika only, plus Phosphor where it shows interface icons.
- Text passes 4.5:1 everywhere (the token notes give the numbers).
- Lessons, quizzes and saving behave exactly as before.
