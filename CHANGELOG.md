# Changelog

All notable changes to the Open in Dinkus extension are listed here.

## 0.3.0 (pre-release)

- New setting `openInDinkus.openMethod` chooses how files and folders are
  handed to Dinkus:
  - **Open with paths** (`paths`) is the default and is what the extension
    did until now.
  - **Open with CLI** (`cli`, experimental) runs the `dinkus` command-line
    tool that comes inside Dinkus 1.15 and later.
  - **Open with URL** (`url`, experimental) sends Dinkus a `dinkus:` link for
    each file and folder. Needs Dinkus 1.15 or later.
- With the two experimental methods, a file that is showing in an editor opens
  at the line the cursor is on (`openInDinkus.openAtCursorLine`, on by
  default), and the new setting `openInDinkus.openInReadMode` opens files in
  Dinkus's Read mode.
- Each experimental method depends on how Dinkus behaves. With the CLI, the
  line is lost when Dinkus has to be started first. With URLs, Dinkus asks
  for permission for a file or folder it has never opened. "Ways of opening"
  in the README lists what to expect from each.
- The three settings named above carry the **Experimental** badge in the
  Settings editor.
- Fixed: **Open in Dinkus** could be missing from the Explorer menu in two
  cases where VS Code loses track of the item that was right-clicked. Its own
  entries, such as **Reveal in Finder**, go missing the same way.
  - With the **Open Editors** section showing and no file open, a right-click
    on the empty area below the files did not offer it.
  - After a window reload, the Markdown file that was selected in the
    Explorer did not offer it until the file was opened or another item was
    clicked.
- In the Explorer, `.md` files that VS Code gives another language, such as
  `SKILL.md`, now get **Open in Dinkus** too.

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
