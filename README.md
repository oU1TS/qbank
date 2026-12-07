# oU1TS Question Bank (`oU1TS QBank`)

A free, ad-free Single Page Application (SPA) for UITS past exam question papers, built by **oU1TS**.

- **Functional Reference:** [UIU Question Bank](https://uiuqb.vercel.app/)
- **Design Reference:** [OurDIU / DIU QBank](https://ourdiu.com/questions)
- **Backend & API Setup Guide:** [`doc/backend_setup_guide.md`](doc/backend_setup_guide.md)

## Features

- **OurDIU-Inspired Material 3 UI:** Expressive `Roboto Flex` display headings, tonal surface layers (`--surface-low`, `--surface`, `--surface-high`), geometric exam-type badges (`Final`, `Mid`, `Quiz`, `Lab`), and light/dark theme toggle.
- **UIUQB-Inspired Hierarchical Explorer:** Browse `Department → Course → Question Type → Papers`, pin `"My Courses"`, read papers in the in-app multi-tab Reader, and download any current folder as a `.zip` via `JSZip`.
- **Search, Batch-Range Filters & Custom ZIP Builder:** Filter by department, course, semester, question type, batch range, or verification status—and bundle custom multi-course + batch-range `.zip` archives.
- **Central oU1TS Supabase Auth:** Shares the centralized `public.profiles` database and OAuth/email login flow from `ou1ts.github.io`.
- **Custom Upload Interface + Google Forms / Sheets / Drive Auto-Sorting:** Students submit papers with Question Type, Department, Semester, Batch, Course, conditional Section (for non-Mid/Final types), and custom notes. Files auto-sort into Google Drive and log into Google Sheets via [`scripts/apps-script-bridge.gs`](scripts/apps-script-bridge.gs).
- **Approval Layer:** Newly uploaded papers appear separately in a grayed-out **Unverified** section until reviewed and approved by moderators.
- **Legacy Drive Migration:** Includes [`scripts/legacy-drive-scanner.gs`](scripts/legacy-drive-scanner.gs) to index an older manually-sorted Google Drive archive into the master sheet.

## Project Structure

- `index.html` — SPA layout, explorer, reader, custom upload & ZIP builder modals, and footer credits
- `style.css` — Material 3 tonal tokens, exam-type colors, unverified grayed-out styles, and responsive layout
- `app.js` — Supabase auth sync, Google Sheets catalog loader (with local demo fallback), explorer, JSZip bundler, and moderator queue
- `scripts/build-env.js` — CI/CD generator for `env-config.js`
- `scripts/apps-script-bridge.gs` — Dedicated-Gmail Google Apps Script Web App bridge
- `scripts/legacy-drive-scanner.gs` — One-time legacy Drive folder indexer
- `doc/backend_setup_guide.md` — Step-by-step guide for Gmail, Form, Sheet, GCC, Apps Script, and Supabase
