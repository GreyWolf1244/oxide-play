# Graphite

A local-first engineering notebook for VEX team **56721K** (robot **Ridge**). Notebooks → sections → entries on real paper pages, rich engineering blocks, and a Print Studio with full control over what prints and how.

**Live:** https://greywolf1244.github.io/oxide-play/graphite/

Source is on branch `graphite-src` of GreyWolf1244/oxide-play; the built app is published into the `graphite/` folder of the `gh-pages` branch (alongside the other sites there).

Everything is stored in the browser (IndexedDB) on the device you use. Use **Settings → Backup** to download a `.graphite` file (all notebooks, images, templates, presets) and **Import** to restore it.

## Features (v0.4)
- **Home**: rotating landscape hero (new image each visit, slow crossfade, dot indicator; add/remove images in Settings), time-of-day greeting, continue-last-entry, quick actions, recent pages with live thumbnails, design-stage coverage with a hint for the thinnest stage. **Ctrl K** searches everything.
- **Quick add (Home)**: *Quick note* (Ctrl/Cmd+Enter, lightly time-stamped) or *Quick image* (choose / drop / paste, optional caption, auto Fig number). Goes to today's entry in the current notebook, otherwise the last one used; *change* picks any entry or makes a *New entry for today*. *Goes under* lists the entry's divisions plus End of page (remembered per entry); content lands at the end of that division, above the next one (End of page lands above the signature lines). Toast with Open / Undo. Logic in `src/lib/quickadd.ts`, UI in `src/screens/QuickAdd.tsx`.
- **Divisions**: `§ Division` block (slash menu, toolbar, + menu): a labeled part of a page (Code, Program, Drive, Intake…) with an optional color chip. Everything after it up to the next division belongs to it. Shows in the inspector outline, prints as a subheading kept with the next block.
- **Phones**: under 760 px the sidebar becomes a bottom tab bar and Home stacks; the editor hides the tree and inspector.
- **Notebooks**: colored notebooks, sections and entries; drag to reorder (and move entries between sections), rename, delete with undo. Entry metadata: date, author, design stage, tags, witness lines.
- **Editor** (TipTap/ProseMirror) on fixed paper pages (Letter/A4/Legal/A5, per notebook) with content flowing across page boundaries and an auto header (team · robot · section, Entry N · Page N). Toolbar + `/` slash menu: headings, bold/italic/underline/strike, text color, highlight, alignment, lists, checklists, tables, **decision matrix** (weighted totals, winner highlight), **test log** (trials table + auto chart), **image** (circle/box/arrow/label/freehand annotations, crop, size %, auto "Fig N.M" captions), **code** (Python/C++ highlighting), **math** (KaTeX), callouts, two columns, page break, signature lines. Inspector: Block (print behavior: keep with next, start on new page, hide in print), Page (metadata, paper, word count, comments, to-dos, save as template), History (version snapshots + restore). Find & replace, comments, autosave.
- **Templates**: one per design stage plus meeting notes, tournament recap, code explanation; save your own.
- **Print Studio**: scope by notebook/sections/entries, stage/author/date filters and page ranges, drag reorder; cover (pick an image, title, subtitle), auto table of contents, section dividers, blank pages for duplex; paper, orientation, every margin, binding gutter, scale, pages per sheet (1/2/4), two-sided mirror margins; color/grayscale, image quality, code theme, comments, watermark; header/footer builder with tokens `{team} {notebook} {section} {entry} {title} {page} {total} {date} {author} {today}`; roman front matter then arabic, start number; live preview (grid/spreads/sheets); presets (Judging copy, Team archive, Quick draft + your own); Export PDF / Print via the browser print dialog.
- **Design**: placeholder (vector tools later).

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
