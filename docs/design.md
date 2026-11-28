# Portfolio design (v4 — "Refined Terminal")

A keyboard-first portfolio that looks like a riced Linux desktop (tiling WM + Neovim), built with
Astro and deployed as static files to GitHub Pages at `https://ashraja941.github.io/portfolio/`.

## Editing content
| What | Where |
| --- | --- |
| Name, tagline, bio, jobs, skills, schools, contact | `src/data/profile.json` |
| Projects (one file each; body = case study) | `src/content/projects/<slug>.md` |
| Project order on the site | `order:` in each project's frontmatter |
| Project screenshot (optional) | put it in `src/assets/projects/<slug>/` and set `image:` in frontmatter |
| Architecture diagrams | `src/lib/diagrams.ts` |
| Résumé | replace `public/resume.pdf` |

Case-study sections (`## Problem`, `## Approach`, `## Results`) can be added to a project's markdown and render automatically.

## Structure
- `src/pages/index.astro`: six workspaces (home, about, work, projects, education, contact).
- `src/pages/projects/[slug].astro`: case-study "buffer" pages; `src/pages/404.astro`.
- `src/scripts/`: `wm.ts` (workspaces, pane focus, BSP tiling), `keymap.ts` (all shortcuts),
  `finder.ts` (fuzzy finder), `shell.ts` + `commands.ts` (interactive shell), `theme.ts`.
- `src/lib/keys.ts`: the shortcut list shown in the which-key popup and the `?` sheet.
- `src/styles/themes.css`: colorschemes as `[data-theme]` token sets.

## Principles
- All content is static HTML; JS only enhances it (the site works without JS).
- Large screens (≥ 900×560) get the tiling-WM layout; smaller screens get a stacked, scrolling layout.
- Standard keys always work; vim-style keys are an optional extra layer; nothing fires while typing.
- Motion is transform/opacity at 150–300 ms, and `prefers-reduced-motion` disables it.

## Commands
`npm run dev` · `npm run build` (type-check + build) · `npm test` (Playwright smoke tests)
