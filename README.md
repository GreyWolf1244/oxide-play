# Graphite

A local-first engineering notebook for VEX team **56721K** (robot **Ridge**). Notebooks → sections → entries on real paper pages, rich engineering blocks, and a Print Studio with full control over what prints and how.

**Live:** https://greywolf1244.github.io/oxide-play/graphite/

Source is on branch `graphite-src` of GreyWolf1244/oxide-play; the built app is published into the `graphite/` folder of the `gh-pages` branch (alongside the other sites there).

Everything is stored in the browser (IndexedDB) on the device you use, and, when you sign in, notebooks you put in your account or a team also sync through Supabase. Use **Settings → Backup** to download a `.graphite` file (all notebooks, images, templates, presets) and **Import** to restore it.

## Accounts, teams and sync
- **Accounts** (email + password, Supabase Auth, email confirmation off): sign up (name, email, password, confirm), sign in, forgot/reset password (emailed link, PKCE; opens back in the app on a "Choose a new password" screen), Settings → Account (name, change password, sign out, sync now). **Continue without an account** keeps the old local-only mode; you can sign in later from Settings. "Hello, {name}" and the default entry author use the account name.
- **Teams**: create (name + number), roles owner / admin / member / viewer. Invite by **link** (`#/join/CODE`) or **8-letter code** (expires in 7 days, revocable, "New link" revokes the old one), or **by email** (the invite shows as a banner when that email signs in or signs up; Graphite doesn't send email, the link is copied to send yourself). Join links work signed out: the auth screen shows "You're invited to join …", and the account joins right after sign-up / sign-in. Team page: members + roles, change role, remove, leave, rename, delete team (owner). Several teams per account with a switcher (sidebar + Team page); the sidebar shows the selected team's notebooks, your personal ones, and ones kept on this device only.
- **Notebooks** have a storage place: *This device only* (local, as before), *My account* (personal, synced) or a *team* (every member can open; viewers read-only). New notebooks go to the selected team (or personal); move existing ones in ⚙ Notebook settings → *Stored in*. On first sign-in on a device, a dialog offers to move this device's notebooks into the account or a team.
- **Sync** (`src/lib/cloud.ts`): Dexie stays the source the UI reads. Dexie hooks mark changed notebooks/sections/entries; a debounced push sends them through the `push_items` RPC (RLS applies), pull fetches rows newer than a cursor, and a Realtime subscription on `items` triggers pulls so others' edits appear live (open entries update in place when you're not typing). Images upload to the private Storage bucket `graphite` (`<uploader uid>/<asset id>`, readable by whoever can read the asset row) and download on demand. Conflicts: last write wins by `updatedAt`, and the losing version of an entry is saved as a snapshot (Inspector → History), so nothing is lost. Presence: "Kyle is editing" on entries via Realtime presence per team. Offline: changes stay on the device and sync when back online; sign-out sends pending changes first, then removes synced notebooks from the device (they stay in the account).
- **Backend**: Supabase project `graphite` (ref `ysybxhlsmilfhhdjgtbo`, us-east-1). Schema, RLS, RPCs, Realtime publication and Storage policies: `supabase/schema.sql` (idempotent; applied with psql/psycopg2 through the session pooler). Tables: `profiles`, `teams`, `team_members`, `team_invites`, `items` (one table for notebook/section/entry/asset rows, `data` = the app's JSON). Only the publishable key is in the client.
- **Tests**: `../test/rls_api.py` (backend: roles, invites, RLS, conflicts; creates and deletes its own users) and `../test/accounts.py a1|b1|a2|a3|c|mig` (two browsers end-to-end; see its docstring).

## Features (v0.4)
- **Home**: rotating landscape hero (new image each visit, slow crossfade, dot indicator; add/remove images in Settings), time-of-day greeting, continue-last-entry, quick actions, recent pages with live thumbnails, design-stage coverage with a hint for the thinnest stage. **Ctrl K** searches everything.
- **Quick add (Home)**: *Quick note* (Ctrl/Cmd+Enter, lightly time-stamped) or *Quick image* (choose / drop / paste, optional caption, auto Fig number). Goes to today's entry in the current notebook, otherwise the last one used; *change* picks any entry or makes a *New entry for today*. *Goes under* lists the entry's divisions plus End of page (remembered per entry); content lands at the end of that division, above the next one (End of page lands above the signature lines). Toast with Open / Undo. Logic in `src/lib/quickadd.ts`, UI in `src/screens/QuickAdd.tsx`.
- **Divisions**: `§ Division` block (slash menu, toolbar, + menu): a labeled part of a page (Code, Program, Drive, Intake…) with an optional color chip. Everything after it up to the next division belongs to it. Shows in the inspector outline, prints as a subheading kept with the next block.
- **Phones** (under 760 px; desktop layout unchanged): bottom tab bar, stacked Home. Editor: the paper zooms to fit the width (pinch or −/＋ to zoom), one-row toolbar (undo/redo, style, B/I, checklist, image, **＋ Insert** sheet, **Aa** format sheet with colors/highlight/align/find/comment), the `/` menu is a bottom sheet above the keyboard, ☰ opens the sections/entries drawer, ⓘ the inspector (Block/Page/History) as a sheet, ⋯ print/find/notebook settings. Print Studio: preview fills the screen, **⚙ Settings** opens all print settings as a bottom sheet.
- **Notebooks**: colored notebooks, sections and entries; drag to reorder (and move entries between sections), rename, delete with undo. Entry metadata: date, author, design stage, tags, witness lines.
- **Editor** (TipTap/ProseMirror) on fixed paper pages (Letter/A4/Legal/A5, per notebook) with content flowing across page boundaries and an auto header (team · robot · section, Entry N · Page N). Toolbar + `/` slash menu: headings, bold/italic/underline/strike, text color, highlight, alignment, lists, checklists, tables, **decision matrix** (weighted totals, winner highlight), **test log** (trials table + auto chart), **image** (circle/box/arrow/label/freehand annotations, crop, size %, auto "Fig N.M" captions), **code** (Python/C++ highlighting), **math** (KaTeX), callouts, two columns, page break, signature lines. Inspector: Block (print behavior: keep with next, start on new page, hide in print), Page (metadata, paper, word count, comments, to-dos, save as template), History (version snapshots + restore). Find & replace, comments, autosave.
- **Templates**: one per design stage plus meeting notes, tournament recap, code explanation; save your own.
- **Print Studio**: scope by notebook/sections/entries, stage/author/date filters and page ranges, drag reorder; cover (pick an image, title, subtitle), auto table of contents, section dividers, blank pages for duplex; paper, orientation, every margin, binding gutter, scale, pages per sheet (1/2/4), two-sided mirror margins; color/grayscale, image quality, code theme, comments, watermark; header/footer builder with tokens `{team} {notebook} {section} {entry} {title} {page} {total} {date} {author} {today}`; roman front matter then arabic, start number; live preview (grid/spreads/sheets); presets (Judging copy, Team archive, Quick draft + your own); Export PDF / Print via the browser print dialog.
- **Design**: placeholder (vector tools later).

## Android app (sideloaded APK)
Capacitor 6 wraps the same web app: `android/` (package `com.greywolf.graphite`, app name Graphite, minSdk 26). The web build is bundled in the APK (`npm run build:app` builds with base `./` into `dist-app/`), so it works fully offline; IndexedDB lives in the app's WebView storage and survives restarts and updates.
- Native bits (`src/lib/native.ts`, all no-ops on the web): Android back button closes the open sheet/dialog/menu first (`src/lib/back.ts`), then goes back through the hash routes, then minimizes on Home. Images: Camera plugin prompt (Take photo / From gallery). Backups: written to `Download/Graphite/` (fallback Documents/Graphite, else the share sheet) with a Share action; import uses the file picker. Print / Export PDF: `GraphitePrint` plugin (`android/app/src/main/java/com/greywolf/graphite/GraphitePrintPlugin.kt`) prints the WebView through Android's PrintManager (Save as PDF is a printer there), using the same `#print-root` layout as the browser.
- Updates: **Uplink** (`android/uplink`, a copy of Daniel's shared module). `UplinkPlugin.kt` bridges it to JS; `src/screens/Updates.tsx` draws Settings → Updates (Check uplink / Download / Install, What's new, Check automatically) and the Home "Incoming transmission" banner. Manifest + APKs live in the Drive folder "Uplink - Graphite" (ids in `android/publish_update.sh`).
- Build (Hark sandbox): `npm run android:sync && android/build.sh` → `android/app/build/outputs/apk/release/app-release.apk`, signed with the release key kept outside the repo (`work/graphite/android-keystore/`, path override `GRAPHITE_KEYSTORE_PROPS`). Ship an update: bump `versionCode`/`versionName` in `android/app/build.gradle` (+ `version` in package.json), build, then `android/publish_update.sh <apk> "note" …`.
- Icons/splash: generated by `work/graphite/android-art/gen.py` (outside the repo).

## Develop
```bash
npm install
npm run dev      # local dev server
npm run build    # type-check + production build into dist/
```
Pushing to `graphite-src` runs `.github/workflows/deploy.yml`, which builds with base `/oxide-play/graphite/` and replaces only the `graphite/` folder on `gh-pages`. Hash routing, so no server rewrites are needed.

## Architecture
- `src/db.ts`: Dexie schema (notebooks, sections, entries, snapshots, assets, heroes, templates, presets, kv).
- `src/blocks/`: block model. `nodes.tsx` (TipTap nodes + React node views), `views.tsx` (shared block views used by both the editor and print), `registry.ts` (slash menu / insert menu).
- `src/editor/`: editor screen, visual pagination plugin (`pagination.ts`), toolbar, inspector, slash menu, annotate modal, find/replace.
- `src/render/StaticDoc.tsx`: read-only renderer of entry JSON for print and thumbnails.
- `src/print/`: Print Studio (`layout.ts` paginates measured blocks into pages, front matter, numbering; `PrintPage.tsx` draws pages).

### Adding a block (e.g. the future SVG vector canvas)
1. Add a view in `src/blocks/views.tsx` (e.g. `CanvasView({attrs, editable, onChange})`, shapes stored as attrs).
2. Add a TipTap node in `src/blocks/nodes.tsx` (`group: 'block', atom: true`, attrs, React node view) and include it in `editorExtensions()` and `PRINTABLE`.
3. Add an entry to `BLOCKS` in `src/blocks/registry.ts` (slash menu + "+" menu).
4. Add a `case` in `StaticNode` in `src/render/StaticDoc.tsx` so it prints.
