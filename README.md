# Open in Dinkus

Open Markdown files and folders from Visual Studio Code in [Dinkus](https://dinkus.textualize.io/), the markdown studio for macOS.

This is an unofficial, community-made extension. It is not affiliated with or endorsed by Textualize, the makers of Dinkus. The Dinkus name and logo belong to Textualize.

## Features

**Open in Dinkus** is available for Markdown files in five places:

| Where | How |
| --- | --- |
| Explorer | Right-click a Markdown file. Select several files first to open them all at once. |
| Editor | Right-click anywhere in an open Markdown file. |
| Editor title bar | Click the Dinkus button (three asterisks) at the top right of a Markdown editor. |
| Editor tab | Right-click the tab of a Markdown file. |
| Command Palette | Press `Cmd+Shift+P` and run **Open in Dinkus**. |

If the file has unsaved changes, they are saved first so that Dinkus shows the same text as VS Code.

A file that is showing in a VS Code editor opens in Dinkus **at the line your cursor is on**. A setting opens files in Dinkus's **Read mode**. See [Settings](#settings).

**Folders** can be opened too: right-click a folder in the Explorer and choose **Open in Dinkus**. Dinkus opens it as a root folder, the same as its own **File > Open Folder…**. Files inside the folder are not saved first.

In the Explorer the entry is in the same place for files and folders: at the end of the first section of the menu, below **Open in Integrated Terminal**. A selection can mix the two, in which case its folders and Markdown files are opened and its other files are left out.

## Dinkus asks for permission

The first time you open a file, Dinkus shows a panel that says **Dinkus needs your permission to open "…"**, with the file already selected. Choose **Open**. Dinkus remembers the file and does not ask about it again, also after it has been restarted. The first time you open a folder, it asks in the same way.

The extension opens everything through a `dinkus:` link, and this is what Dinkus does with a link to something it has not been given before. The extension cannot see the panel or answer it.

- **Several new files at once.** Dinkus asks about the first one only, and the others do not open. Open new files one at a time, or open their folder first.
- **To be asked less often.** Right-click the folder in the Explorer and choose **Open in Dinkus**. While that folder is open in Dinkus, the files inside it open without a question.
- **Cancel** opens nothing, and the extension shows no error, because Dinkus does not report it.
- **A second request while the panel is up** can be lost. Answer the panel, then try again.

## Requirements

- macOS on an Apple Silicon Mac. Dinkus is a Mac-only app.
- [Dinkus](https://dinkus.textualize.io/) 1.15 or later, installed from the Mac App Store. Earlier versions do not have the `dinkus:` links the extension uses.
- VS Code 1.90 or later.

No other setup is needed. You do not have to add anything to your `PATH` or create a shell alias.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `openInDinkus.showEditorTitleButton` | `true` | Shows the button in the editor title bar. Turn it off to hide the button and keep the menu entries. |
| `openInDinkus.saveBeforeOpening` | `true` | Saves unsaved changes before opening a file. With this off, Dinkus shows the last saved version. |
| `openInDinkus.openAtCursorLine` | `true` | Opens a file at the line the cursor is on in VS Code. This applies to a file that is showing in an editor. With this off, or for any other file, no line is passed and Dinkus picks the place itself. |
| `openInDinkus.openInReadMode` | `false` | Switches Dinkus to Read mode when opening a file. |

Two things to know about Read mode:

- It also applies to the other documents in that Dinkus window, and turning the setting off does not switch Dinkus back. Use the **Edit | Read** switch in Dinkus's title bar.
- When the file is already open in Dinkus in a tab that is not the one in front, Dinkus switches to the tab and does not go to the line.

## Keyboard shortcut

The extension does not claim a shortcut by default. To add one, run **Preferences: Open Keyboard Shortcuts (JSON)** from the Command Palette and add an entry such as:

```json
{
  "key": "cmd+alt+d",
  "command": "openInDinkus.open",
  "when": "editorLangId == markdown"
}
```

## Pictures in your documents

The extension asks Dinkus for the file itself, so Dinkus opens it on its own rather than as part of a folder. That affects pictures the document links to:

- **Relative paths** such as `images/chart.png` or `../images/chart.png`: the first time, Dinkus asks for permission to read the folder the pictures are in. Choose **Allow…** to let Dinkus show them. It does not ask while that folder is open in Dinkus.
- **Paths that start with a slash** such as `/images/chart.png`: these are not shown. Dinkus resolves them from the root of a folder opened with **File > Open Folder…**, and a file opened from another app has no such folder. To see these pictures, open the folder in Dinkus (right-click it in the Explorer and choose **Open in Dinkus**) and choose the document from its folder pane.

## Limitations

- Only files and folders stored on your Mac can be opened. Files in a remote workspace (SSH, a dev container, WSL, Codespaces) or a virtual workspace live somewhere Dinkus cannot reach, so the menu entries are hidden for them.
- A new file must be saved to disk before it can be opened in Dinkus.
- The menu entries appear only for files VS Code recognises as Markdown and, in the Explorer, for folders.
- While a folder is open in Dinkus, a file can open in a Dinkus window behind the folder's, or a second time in a new window. Look in Dinkus's **Window** menu.
- The extension knows that macOS passed the request to Dinkus, and not what Dinkus did with it. See [Dinkus asks for permission](#dinkus-asks-for-permission).

## Privacy and security

- The extension collects no data and makes no network requests.
- It has no runtime dependencies.
- It runs only when you use the command. It does nothing at startup or in the background.
- Files and folders are handed to Dinkus as `dinkus:` links through the macOS `open` tool, addressed by Dinkus's app identifier. Each path is percent-encoded in its link and never passes through a shell, so unusual characters in a name cannot run commands or add anything to the request.

To report a security problem, see [SECURITY.md](SECURITY.md).

## Troubleshooting

- **"Dinkus does not appear to be installed on this Mac."** Install Dinkus from the Mac App Store, then try again.
- **Dinkus comes to the front and the file is not there.** Look for the permission panel described in [Dinkus asks for permission](#dinkus-asks-for-permission); it can be behind another window. Then check the other Dinkus windows, and that Dinkus is version 1.15 or later (**Dinkus > About Dinkus**).
- **Nothing happens, or you see another error.** Run **Output: Show Output Channels…** from the Command Palette and choose **Open in Dinkus** to see the log, then [open an issue](https://github.com/cdwilson/open-in-dinkus/issues) with what it shows.

## License

[MIT](LICENSE)
