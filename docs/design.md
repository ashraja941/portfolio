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
- : six sections in recruiter order: home (neofetch, highlights, shell), work, projects,
  about, education, contact. They scroll like a normal page; on large screens each one is at least one screen tall.
- : case-study pages; .
- : Hyprland-style **dwindle** layout (each new window splits the newest one, along its
  longer side; inner gaps; unit-tested in ). Projects are tiled four per screen.
- :  (current section, pane focus, tiling + the once-per-session open animation),
   (all shortcuts and click actions), ,  + , .
- : the shortcut list shown in the which-key popup (leader ) and the  sheet.
- : highlights impact numbers (15%, 500,000+, 2×) in job bullets and project summaries.
- : colorschemes as  token sets.

## Principles
- Recruiters first: highlights on the first screen, every job bullet expanded, full project summaries,
  and Search / Résumé / Email always one click away (status bar on desktop, top bar on phones).
- All content is static HTML; JS only enhances it (the site works without JS).
- Keyboard, mouse and touch are all first-class. Space, arrows, wheel and touch scroll natively;
  vim-style keys are an optional layer; nothing fires while typing. Key hints only show for a mouse/trackpad + keyboard.
- Large screens (≥ 900×560) get the tiled panes; phones get stacked cards, a top bar and a 44px tab bar.
- The tiling open animation (Hyprland popin + move, ) plays once per
  browser session; never on return from a project, on reload, on resize, or with .

## Commands
`npm run dev` · `npm run build` (type-check + build) · `npm test` (Playwright smoke tests)
