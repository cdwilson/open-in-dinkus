# Changelog

All notable changes to the Open in Dinkus extension are documented in this
file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Versions are numbered as in
[Semantic Versioning](https://semver.org/spec/v2.0.0.html), with one
difference: the Visual Studio Marketplace does not accept pre-release
suffixes such as `-beta.1`, so a pre-release is a version with an odd minor
number, such as 0.3.0, and a release has an even one.

## [Unreleased]

## [0.3.2] - 2026-12-23

Pre-release.

### Added

- Setting `openInDinkus.openMode` (experimental). With the two experimental
  methods, it opens files and folders in Dinkus's **Read mode** or in its
  **Watch mode**, which is new in Dinkus 1.18: a document in Watch mode
  follows the file on disk and cannot be edited. The default, **Leave
  unchanged**, asks for no mode.
- Setting `openInDinkus.openInFolderWindow` (experimental). With the two
  experimental methods, a file opens as a tab in the Dinkus window of its
  folder, where pictures whose path starts with a slash show. It works when
  the folder is open in Dinkus as its only window.

### Changed

- **Open with CLI** and **Open with URL** now need Dinkus 1.18 or later, and
  the README describes what that version does. Dinkus 1.18 fixed two of their
  limits: with the CLI, a file now opens at the cursor line when Dinkus has
  to be started first, and in Read mode the line no longer arrives one
  request late. "Ways of opening" in the README lists the limits that are
  left, and what a folder that is open in Dinkus changes.

### Removed

- Setting `openInDinkus.openInReadMode`. Set `openInDinkus.openMode` to
  `read` in its place. The old setting is no longer read.

## [0.3.1] - 2026-12-13

Pre-release.

Nothing in the extension has changed: this version works exactly as 0.3.0
does. It was published to test the release process, which now sends each
version to [Open VSX](https://open-vsx.org/extension/cdwilson/open-in-dinkus)
as well as to the Visual Studio Marketplace. Open VSX is where editors such
as Cursor, Windsurf and VSCodium get their extensions.

## [0.3.0] - 2026-12-12

Pre-release.

### Added

- Setting `openInDinkus.openMethod`, which chooses how files and folders are
  handed to Dinkus:
  - **Open with paths** (`paths`) is the default and is what the extension
    did until now.
  - **Open with CLI** (`cli`, experimental) runs the `dinkus` command-line
    tool that comes inside Dinkus 1.15 and later.
  - **Open with URL** (`url`, experimental) sends Dinkus a `dinkus:` link for
    each file and folder. Needs Dinkus 1.15 or later.

  Each experimental method depends on how Dinkus behaves. With the CLI, the
  line is lost when Dinkus has to be started first. With URLs, Dinkus asks
  for permission for a file or folder it has never opened. "Ways of opening"
  in the README lists what to expect from each.
- Setting `openInDinkus.openAtCursorLine`, on by default. With the two
  experimental methods, a file that is showing in an editor opens at the line
  the cursor is on.
- Setting `openInDinkus.openInReadMode`. With the two experimental methods,
  it opens files in Dinkus's Read mode.
- **Experimental** badge in the Settings editor on the three settings above.

### Changed

- In the Explorer, `.md` files that VS Code gives another language, such as
  `SKILL.md`, now get **Open in Dinkus** too.

### Fixed

- **Open in Dinkus** could be missing from the Explorer menu in two cases
  where VS Code loses track of the item that was right-clicked. Its own
  entries, such as **Reveal in Finder**, go missing the same way.
  - With the **Open Editors** section showing and no file open, a right-click
    on the empty area below the files did not offer it.
  - After a window reload, the Markdown file that was selected in the
    Explorer did not offer it until the file was opened or another item was
    clicked.

## [0.2.0] - 2026-11-16

### Added

- **Open in Dinkus** for folders in the Explorer context menu. It opens the
  folder in Dinkus as a root folder.
- A selection that mixes folders and files opens its folders and its Markdown
  files.

### Changed

- The Explorer entry for Markdown files has moved from the top of the first
  section of the context menu to the end of it, below **Open in Integrated
  Terminal**, so it is in the same place for files and folders.

## [0.1.0] - 2026-11-15

Initial release. Known limitation: pictures whose path starts with a slash
(`/images/chart.png`) are not shown, because Dinkus only resolves them inside
a folder it has opened.

### Added

- **Open in Dinkus** command for Markdown files, available from the Explorer
  context menu, the editor context menu, the editor tab context menu, a button
  in the editor title bar, and the Command Palette.
- Opening every Markdown file in an Explorer multi-selection.
- Setting `openInDinkus.saveBeforeOpening`, which saves unsaved changes before
  opening, so Dinkus shows the current text.
- Setting `openInDinkus.showEditorTitleButton`, which can hide the title bar
  button.

[Unreleased]: https://github.com/cdwilson/open-in-dinkus/compare/v0.3.2...HEAD
[0.3.2]: https://github.com/cdwilson/open-in-dinkus/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/cdwilson/open-in-dinkus/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/cdwilson/open-in-dinkus/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/cdwilson/open-in-dinkus/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/cdwilson/open-in-dinkus/releases/tag/v0.1.0
