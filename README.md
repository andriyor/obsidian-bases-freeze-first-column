# Bases Freeze First Column

An Obsidian plugin that keeps the first column of a Bases table in view while you scroll sideways.

Bases deletes table cells that are scrolled out of view, so a CSS snippet can't pin a column. This plugin draws its
own copy of the first column (the header and every row on screen), pinned to the left edge, and shows it once the
table is scrolled sideways. Clicking a pinned cell opens its note.

## Install

With [BRAT](https://github.com/TfTHacker/obsidian42-brat): add `andriyor/obsidian-bases-freeze-first-column`.

By hand: copy `main.js`, `manifest.json` and `styles.css` from a release into
`<vault>/.obsidian/plugins/freeze-first-column/`, then enable **Bases Freeze First Column** under Community plugins.

## Limits

- It reads Bases internals, which aren't public API, so an Obsidian update can break it.
- Only bases opened in their own tab, not bases embedded in a note. Desktop only.
- Pinned cells show plain text and can't be edited.

## Build

```sh
npm install
npm run build   # or npm run dev to rebuild on save
```
