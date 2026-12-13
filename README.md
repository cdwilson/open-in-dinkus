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

If the file has unsaved changes, they are saved first so that Dinkus shows the
same text as VS Code.
This behavior can be turned off in the VS Code settings (see
[Settings](#settings)).

A setting chooses between three ways of handing things to Dinkus.
With two of them, a file that is showing in a VS Code editor opens in Dinkus
**at the line your cursor is on**, and a further setting opens files in Dinkus's
**Read mode** (see [Ways of opening](#ways-of-opening)).

**Folders** can be opened too: right-click a folder in the Explorer and choose **Open in Dinkus**. Dinkus opens it as a root folder, the same as its own **File > Open Folder…**. (note: any open files inside the folder are not saved first).

In the Explorer the entry is in the same place for files and folders: at the end of the first section of the menu, below **Open in Integrated Terminal**. A selection can mix the two, in which case its folders and Markdown files are opened and its other files are left out.

## Ways of opening

The `openInDinkus.openMethod` setting chooses how files and folders are handed to Dinkus. **Open with paths** is the default, and it is what earlier versions of the extension did. The other two are experimental: they use parts of Dinkus that are new, and they are the only way to get the cursor line and Read mode.

| | Open with paths | Open with CLI | Open with URL |
| --- | --- | --- | --- |
| Value of the setting | `paths` | `cli` | `url` |
| Dinkus version | Any | 1.15 or later | 1.15 or later |
| Opens at the cursor line | No | Yes, when one file is opened | Yes |
| Opens in Read mode | No | Yes | Yes |
| Dinkus asks for permission | No | No | Yes, for a file or folder it has never opened |
| Dinkus is not running yet | Works | The file opens without the line | Works |
| Several files at once | All open | All open, without the line | All open at their lines, but of new files only the first |

The limits listed below for each method come from Dinkus, or from the tool that comes with it, and not from this extension, unless the entry says otherwise. They were found with Dinkus 1.16.0 and may change with a later version. The extension hands the request over and cannot see what Dinkus does with it, so it reports no error in any of these cases.

### Open with paths

The extension hands the files and folders to macOS, which passes them to Dinkus the way it does when you double-click a file in the Finder.

- **No line and no Read mode.** A path cannot carry either. The two settings for them do nothing when this method is selected.
- **While a folder is open in Dinkus,** opening a file in that folder opens in a new window, or as a tab in a window of documents behind the folder's window.

### Open with CLI (experimental)

The extension runs the `dinkus` command-line tool that comes inside the Dinkus app.
You do not need to install the tool with **Dinkus > Install Command Line Tool…**
because the extension runs the tool at `/Applications/Dinkus.app/Contents/Resources/bin/dinkus`, which is where the Mac App Store
installs Dinkus.

- **Dinkus is not running yet:** the file opens, but not at the line, because the line reaches Dinkus before the file has opened. Read mode does arrive. Open the file again once Dinkus is up.
- **Several files at once:** no line is passed. The tool takes one line, for the first file it is given, so the extension passes the line only when a single file is opened.
- **A folder with Read mode on** opens twice, in two windows.
- **While a folder is open in Dinkus,** a file opens twice.
- **Read mode and the line:** see [Read mode](#read-mode) below. With this method it affects every file opened while Dinkus is already in Read mode.

### Open with URL (experimental)

The extension sends Dinkus a `dinkus:` link for each file and folder, with the line and the mode in the link.

- **Dinkus asks for permission** for a file or folder it has never opened, by any method. It shows a panel that says **Dinkus needs your permission to open "…"**, with the file already selected. Choose **Open**. Dinkus remembers the file and does not ask about it again, also after it has been restarted.
- **Several new files at once:** Dinkus asks about the first one only, and the others do not open. Open new files one at a time, or open their folder first.
- **To be asked less often,** right-click the folder in the Explorer and choose **Open in Dinkus**. While that folder is open in Dinkus, the files inside it open without a question.
- **Cancel** in the panel opens nothing.
- **A second request while the panel is up** can be lost. Answer the panel, then try again.
- **While a folder is open in Dinkus,** a file can open in a window behind the folder's window, or a second time in a new window. Look in Dinkus's **Window** menu.
- **Read mode and the line:** see [Read mode](#read-mode) below.

### Read mode

`openInDinkus.openInReadMode` works with **Open with CLI** and **Open with URL**.

- **It is not limited to the one file.** The other documents in that Dinkus window show in Read mode too.
- **Turning the setting off does not switch Dinkus back** to Edit mode. Use the **Edit | Read** switch in Dinkus's title bar.
- **The line arrives one request late** for a file that is already open in a Dinkus window that is in Read mode. The view stays where it was, and the next time the file is opened it goes to the line that was asked for the time before. A file that Dinkus opens fresh, or one that is opened as Dinkus switches from Edit to Read mode, goes to the right line.

## Requirements

- macOS on an Apple Silicon Mac. Dinkus is a Mac-only app.
- [Dinkus](https://dinkus.textualize.io/) installed from the Mac App Store. **Open with CLI** and **Open with URL** need Dinkus 1.15 or later.
- VS Code 1.90 or later.

No other setup is needed. You do not have to add anything to your `PATH` or create a shell alias.

## Settings

| Setting | Default | Experimental | What it does |
| --- | --- | --- | --- |
| `openInDinkus.showEditorTitleButton` | `true` | No | Shows the button in the editor title bar. Turn it off to hide the button and keep the menu entries. |
| `openInDinkus.saveBeforeOpening` | `true` | No | Saves unsaved changes before opening a file. With this off, Dinkus shows the last saved version. |
| `openInDinkus.openMethod` | `paths` | Yes | How files and folders are handed to Dinkus: `paths`, `cli` or `url`. In the Settings editor these are **Open with paths**, **Open with CLI (experimental)** and **Open with URL (experimental)**. See [Ways of opening](#ways-of-opening). |
| `openInDinkus.openAtCursorLine` | `true` | Yes | Opens a file at the line the cursor is on in VS Code. This applies to a file that is showing in an editor, and it needs **Open with CLI** or **Open with URL**. Otherwise no line is passed and Dinkus picks the place itself. |
| `openInDinkus.openInReadMode` | `false` | Yes | Switches Dinkus to Read mode when opening a file. It needs **Open with CLI** or **Open with URL**. See [Read mode](#read-mode). |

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

With every method, Dinkus is given the file itself and opens it on its own rather than as part of a folder. That affects pictures the document links to:

- **Relative paths** such as `images/chart.png` or `../images/chart.png`: the first time, Dinkus asks for permission to read the folder the pictures are in. Choose **Allow…** to let Dinkus show them. It does not ask while that folder is open in Dinkus.
- **Paths that start with a slash** such as `/images/chart.png`: these are not shown. Dinkus resolves them from the root of a folder opened with **File > Open Folder…**, and a file opened from another app has no such folder. To see these pictures, open the folder in Dinkus (right-click it in the Explorer and choose **Open in Dinkus**) and choose the document from its folder pane.

## Limitations

- Only files and folders stored on your Mac can be opened. Files in a remote workspace (SSH, a dev container, WSL, Codespaces) or a virtual workspace live somewhere Dinkus cannot reach, so the menu entries are hidden for them.
- A new file must be saved to disk before it can be opened in Dinkus.
- The menu entries appear only for files VS Code recognises as Markdown and, in the Explorer, for folders.
- The extension knows that the request was handed to Dinkus, and not what Dinkus did with it. Each way of opening has limits of its own that come from Dinkus: see [Ways of opening](#ways-of-opening).

## Privacy and security

- The extension collects no data and makes no network requests.
- It has no runtime dependencies.
- It runs only when you use the command. It does nothing at startup or in the background.
- With **Open with paths** and **Open with URL**, files and folders are handed to Dinkus through the macOS `open` tool, addressed by Dinkus's app identifier. Their names are passed as data and never through a shell, so unusual characters in a name cannot run commands. In a `dinkus:` link the path is percent-encoded, so a name cannot add anything to the request either.
- With **Open with CLI**, the extension runs the `dinkus` tool that is part of the Dinkus app, and passes it the names as separate arguments. The tool is a shell script written by the makers of Dinkus, and it runs other standard macOS tools.

To report a security problem, see [SECURITY.md](SECURITY.md).

## Troubleshooting

- **"Dinkus does not appear to be installed on this Mac."** Install Dinkus from the Mac App Store, then try again.
- **Dinkus comes to the front and the file is not there.** Check the other Dinkus windows in its **Window** menu. With **Open with URL**, look for Dinkus's permission panel, which can be behind another window, and check that Dinkus is version 1.15 or later (**Dinkus > About Dinkus**). [Ways of opening](#ways-of-opening) lists what each method does.
- **The file opened at the wrong place, or twice.** See the limits of the method you chose in [Ways of opening](#ways-of-opening). **Open with paths** has the fewest.
- **"The dinkus command-line tool was not found…"** **Open with CLI** needs Dinkus 1.15 or later in the Applications folder. Update Dinkus, or choose another method.
- **Open in Dinkus is missing from the Explorer menu of a Markdown file.** Right-click another file or folder, then the first one again. VS Code sometimes loses track of the item that was right-clicked, and its own entries such as **Reveal in Finder** are missing then too.
- **Nothing happens, or you see another error.** Run **Output: Show Output Channels…** from the Command Palette and choose **Open in Dinkus** to see the log, then [open an issue](https://github.com/cdwilson/open-in-dinkus/issues) with what it shows.

## License

[MIT](LICENSE)
