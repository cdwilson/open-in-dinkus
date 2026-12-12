# Changelog

All notable changes to the Open in Dinkus extension are listed here.

## 0.3.0

- Files and folders are now opened through Dinkus's `dinkus:` links, in one
  request. **Dinkus 1.15 or later is needed.**
- **Dinkus now asks for permission** the first time a file or folder is
  opened, in a panel that says "Dinkus needs your permission to open …".
  Choose **Open**. It remembers a file from then on. When several new files
  are opened at once, it asks about the first one only and the others do not
  open. See "Dinkus asks for permission" in the README.
- A file that is showing in an editor opens at the line the cursor is on
  (`openInDinkus.openAtCursorLine`, on by default).
- New setting `openInDinkus.openInReadMode` opens files in Dinkus's Read mode.
  It is off by default.

## 0.2.0

- **Open in Dinkus** now appears for folders in the Explorer context menu and
  opens the folder in Dinkus as a root folder.
- A selection that mixes folders and files opens its folders and its Markdown
  files.
- The Explorer entry for Markdown files has moved from the top of the first
  section of the context menu to the end of it, below **Open in Integrated
  Terminal**, so it is in the same place for files and folders.

## 0.1.0

Initial release.

- **Open in Dinkus** command for Markdown files, available from the Explorer
  context menu, the editor context menu, the editor tab context menu, a button
  in the editor title bar, and the Command Palette.
- Opens every Markdown file in an Explorer multi-selection.
- Saves unsaved changes before opening, so Dinkus shows the current text
  (`openInDinkus.saveBeforeOpening`).
- The title bar button can be hidden (`openInDinkus.showEditorTitleButton`).

Known limitation: pictures whose path starts with a slash (`/images/chart.png`)
are not shown, because Dinkus only resolves them inside a folder it has opened.
