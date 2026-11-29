# Portfolio design (v4 — "Refined Terminal")

A keyboard-first portfolio that looks like a riced Linux desktop (tiling WM + Neovim), built with
Astro and deployed as static files to GitHub Pages at `https://ashraja941.github.io/portfolio/`.

## Editing content
| What | Where |
| --- | --- |
| Name, tagline, bio, jobs, skills, schools, contact | `src/data/profile.json` |
| Home "highlights" cards (value, label, source link) | `highlights` in `src/data/profile.json` |
| Projects (one file each; body = case study) | `src/content/projects/<slug>.md` |
| Project order on the site | `order:` in each project's frontmatter |
| Project screenshot (optional) | put it in `src/assets/projects/<slug>/` and set `image:` in frontmatter |
| Architecture diagrams | `src/lib/diagrams.ts` |
| Résumé | replace `public/resume.pdf` |

Case-study sections (`## Problem`, `## Approach`, `## Results`) can be added to a project's markdown and render automatically.

## Structure
- `src/pages/index.astro`: six sections in recruiter order: home (neofetch, highlights, shell), work, projects,
  about, education, contact. They scroll like a normal page; on large screens each one is at least one screen tall.
- `src/pages/projects/[slug].astro`: case-study pages; `src/pages/404.astro`.
- Projects: all on one screen, tiled as a CSS grid of equal windows (4 × 2 on large screens), most important
  top-left; stacked cards on phones.
- `src/scripts/`: `wm.ts` (current section, screen paging, pane focus),
  `keymap.ts` (all shortcuts and click actions), `finder.ts`, `shell.ts` + `commands.ts`, `theme.ts`.
- `src/lib/keys.ts`: the shortcut list shown in the which-key popup (leader `,`) and the `?` sheet.
- `src/lib/text.ts`: highlights impact numbers (15%, 500,000+, 2×) in job bullets and project summaries.
- `src/styles/themes.css`: colorschemes as `[data-theme]` token sets.

## Principles
- Recruiters first: highlights on the first screen, every job bullet expanded, full project summaries,
  and Search / Résumé / Email always one click away (status bar on desktop, top bar on phones).
- All content is static HTML; JS only enhances it (the site works without JS).
- Keyboard, mouse and touch are all first-class. Space, arrows, wheel and touch scroll natively;
  vim-style keys are an optional layer; nothing fires while typing. Key hints only show for a mouse/trackpad + keyboard.
- Large screens (≥ 900×560) get the tiled panes; phones get stacked cards, a top bar and a 44px tab bar.
- Large screens page one screen per scroll gesture; sections taller than the screen scroll freely.
- No start-up animations. Motion is tied to actions: opening a project grows the clicked card into the
  case-study pane (shared `view-transition-name` `card-<slug>`, contents revealed at real size, ~0.4 s), and
  closing it shrinks the pane back into its card. Off with `prefers-reduced-motion`.
- Closing works like Vim: `q`, `Esc` or `Ctrl+C` (Ctrl+C still copies when text is selected).

## Commands
`npm run dev` · `npm run build` (type-check + build) · `npm test` (Playwright smoke tests)
