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
**at the line your cursor is on**. Further settings open files in Dinkus's
**Read mode** or **Watch mode**, and as a **tab in the window of their folder**
(see [Ways of opening](#ways-of-opening)).

**Folders** can be opened too: right-click a folder in the Explorer and choose **Open in Dinkus**. Dinkus opens it as a root folder, the same as its own **File > Open Folder…**. (note: any open files inside the folder are not saved first).

In the Explorer the entry is in the same place for files and folders: at the end of the first section of the menu, below **Open in Integrated Terminal**. A selection can mix the two, in which case its folders and Markdown files are opened and its other files are left out.

## Ways of opening

The `openInDinkus.openMethod` setting chooses how files and folders are handed to Dinkus. **Open with paths** is the default, and it is what earlier versions of the extension did. The other two are experimental: they use parts of Dinkus that are new, and they are the only way to get the cursor line, a mode and the folder's window.

| | Open with paths | Open with CLI | Open with URL |
| --- | --- | --- | --- |
| Value of the setting | `paths` | `cli` | `url` |
| Dinkus version | Any | 1.18 or later | 1.18 or later |
| Opens at the cursor line | No | Yes, when one file is opened | Yes |
| Opens in Read or Watch mode | No | Yes | Yes |
| Opens as a tab in the folder's window | No | Yes | Yes |
| Dinkus asks for permission | No | No, unless it is asked for the folder's window | Yes, for a file or folder that is not in its Recent list |
| Several files at once | All open | All open, without the line | All open at their lines, but of files that need permission only the first |

The limits listed below come from Dinkus, or from the tool that comes with it, and not from this extension, unless the entry says otherwise. They were found with Dinkus 1.18.0 and may change with a later version. The extension hands the request over and cannot see what Dinkus does with it, so it reports no error in any of these cases.

### Open with paths

The extension hands the files and folders to macOS, which passes them to Dinkus the way it does when you double-click a file in the Finder.

- **No line, no mode and no folder's window.** A path cannot carry any of them. The three settings for them do nothing when this method is selected.
- **While a folder is open in Dinkus,** a file inside that folder sometimes opens twice: as a tab in the folder's window, and again on its own. See [While a folder is open in Dinkus](#while-a-folder-is-open-in-dinkus).

### Open with CLI (experimental)

The extension runs the `dinkus` command-line tool that comes inside the Dinkus app.
You do not need to install the tool with **Dinkus > Advanced > Install Command Line Tool…**
because the extension runs the tool at `/Applications/Dinkus.app/Contents/Resources/bin/dinkus`, which is where the Mac App Store
installs Dinkus.

- **Several files at once:** no line is passed. The tool takes one line, for the first file it is given, so the extension passes the line only when a single file is opened.
- **A folder, with a mode chosen,** opens in two windows when Dinkus is already running and the folder is not open in it. This was seen with Read mode.
- **While a folder is open in Dinkus,** a file that is opened with a line can open again, in one or two new windows. See [While a folder is open in Dinkus](#while-a-folder-is-open-in-dinkus).

### Open with URL (experimental)

The extension sends Dinkus a `dinkus:` link for each file and folder. The line, the mode and the request for the folder's window are part of the link.

- **Dinkus asks for permission** for a file or folder that is not in its Recent list. It shows a panel that says **Dinkus needs your permission to open "…"**, with the file already selected. Choose **Open**.
- **Dinkus remembers 20 files and folders:** the ones in its Recent list, whichever method opened them, also after it has been restarted. When a file has dropped off that list, Dinkus asks about it again.
- **Several files that need permission, at once:** Dinkus asks about the first one only, and the others do not open. Open such files one at a time, or open their folder first.
- **To be asked less often,** right-click the folder in the Explorer and choose **Open in Dinkus**. While that folder is open in Dinkus, the files inside it open without a question.
- **Cancel** in the panel opens nothing.
- **Answer the panel before you open anything else.** A second request while the panel is up can be lost. It can also bring up a second panel, and one of the two can then stay on the screen and answer neither button until you quit Dinkus.
- **While a folder is open in Dinkus,** a file can open behind the front window, or again in a new window. See [While a folder is open in Dinkus](#while-a-folder-is-open-in-dinkus).

### While a folder is open in Dinkus

A folder window in Dinkus changes where a file lands, with every method. What happens varies from one request to the next.

- **The file can open in a window behind the front one.** Dinkus comes to the front and the window you see has not changed. Look in Dinkus's **Window** menu.
- **The file can open again in a new window,** although it is open already. Opening the same file several times can leave it in several windows.
- **The file does not join the folder's window** unless you ask for that: see [A tab in the folder's window](#a-tab-in-the-folders-window). With **Open with paths** it sometimes does, and then it opens on its own as well.
- **A folder that is open already** can get a second window. This was seen with **Open with URL** when a window of documents was in front.

None of this was seen with a single window of documents and no folder window: a file then opens as a tab in that window, or Dinkus switches to the tab it is in.

### Read mode and Watch mode

`openInDinkus.openMode` works with **Open with CLI** and **Open with URL**. It asks Dinkus to switch to Read mode, or to Watch mode, in which a document follows the file on disk and cannot be edited. With `unchanged`, which is the default, the extension asks for no mode.

- **A new Dinkus window starts in the mode chosen in Dinkus,** under **Settings > General > Open in**. With `unchanged`, that is the mode a file opens in.
- **It is not limited to the one file.** The other documents in that Dinkus window show in the same mode too.
- **Folders take the mode too.** A folder that is opened with a mode chosen opens in that mode.
- **Nothing switches Dinkus back to Edit mode,** which is why the setting has no value for it. Setting it back to `unchanged` leaves a window in the mode it is in. Use the **Edit | Read | Watch** switch in Dinkus's title bar.

### A tab in the folder's window

`openInDinkus.openInFolderWindow` works with **Open with CLI** and **Open with URL**. Dinkus then opens a file as a tab in the window of its folder, and not as a document on its own. In that window, pictures whose path starts with a slash show: see [Pictures in your documents](#pictures-in-your-documents). Folders open as they always do.

- **Open the folder in Dinkus first, as its only window.** Right-click the folder in the Explorer and choose **Open in Dinkus**. It can be the file's own folder or one further up, such as the workspace folder. Files inside it then open as tabs in that window, without a question.
- **With a window of documents open as well,** Dinkus tends to put the file there and not in the folder's window. It gives that window the file's own folder and keeps its tabs. A picture whose path starts with a slash then shows only if that folder is the one its path counts from.
- **A file that is already open on its own usually stays where it is.** Dinkus switches to its tab, and the pictures still do not show. Close that tab in Dinkus, then open the file again.
- **When no folder that contains the file is open in Dinkus,** Dinkus asks for permission for a file that is not in its Recent list, also with **Open with CLI**. It then says **Couldn't open the folder**, and opens the file in a window with an empty folder pane, where those pictures do not show.

## Requirements

- macOS on an Apple Silicon Mac. Dinkus is a Mac-only app.
- [Dinkus](https://dinkus.textualize.io/) installed from the Mac App Store. **Open with CLI** and **Open with URL** need Dinkus 1.18 or later.
- VS Code 1.90 or later.

No other setup is needed. You do not have to add anything to your `PATH` or create a shell alias.

## Settings

| Setting | Default | Experimental | What it does |
| --- | --- | --- | --- |
| `openInDinkus.showEditorTitleButton` | `true` | No | Shows the button in the editor title bar. Turn it off to hide the button and keep the menu entries. |
| `openInDinkus.saveBeforeOpening` | `true` | No | Saves unsaved changes before opening a file. With this off, Dinkus shows the last saved version. |
| `openInDinkus.openMethod` | `paths` | Yes | How files and folders are handed to Dinkus: `paths`, `cli` or `url`. In the Settings editor these are **Open with paths**, **Open with CLI (experimental)** and **Open with URL (experimental)**. See [Ways of opening](#ways-of-opening). |
| `openInDinkus.openAtCursorLine` | `true` | Yes | Opens a file at the line the cursor is on in VS Code. This applies to a file that is showing in an editor, and it needs **Open with CLI** or **Open with URL**. Otherwise no line is passed and Dinkus picks the place itself. |
| `openInDinkus.openMode` | `unchanged` | Yes | The mode Dinkus is asked to switch to when opening a file or folder: `unchanged` for none, `read` or `watch`. In the Settings editor these are **Leave unchanged**, **Read mode** and **Watch mode**. It needs **Open with CLI** or **Open with URL**. See [Read mode and Watch mode](#read-mode-and-watch-mode). |
| `openInDinkus.openInFolderWindow` | `false` | Yes | Opens a file as a tab in the Dinkus window of its folder. It works when the folder is open in Dinkus as its only window, and it needs **Open with CLI** or **Open with URL**. See [A tab in the folder's window](#a-tab-in-the-folders-window). |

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

Unless `openInDinkus.openInFolderWindow` is on, Dinkus is given the file itself and opens it on its own rather than as part of a folder, with every method. That affects pictures the document links to:

- **Relative paths** such as `images/chart.png` or `../images/chart.png`: the first time, Dinkus asks for permission to read the folder the pictures are in. Choose **Allow…** to let Dinkus show them. It does not ask while that folder is open in Dinkus.
- **Paths that start with a slash** such as `/images/chart.png`: these are not shown. Dinkus resolves them from the root of the folder that a window has open, and a file that opens on its own has no such folder. To see these pictures, open the folder in Dinkus (right-click it in the Explorer and choose **Open in Dinkus**). Then choose the document from its folder pane, or turn on `openInDinkus.openInFolderWindow`, so that **Open in Dinkus** puts the file in that window when it is the only one: see [A tab in the folder's window](#a-tab-in-the-folders-window).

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
- **Dinkus comes to the front and the file is not there.** Check the other Dinkus windows in its **Window** menu: while a folder is open in Dinkus, a file can open behind the front window. With **Open with URL**, look for Dinkus's permission panel, which can be behind another window. With either experimental method, check that Dinkus is version 1.18 or later (**Dinkus > About Dinkus**). [Ways of opening](#ways-of-opening) lists what each method does.
- **The file opened in the wrong window, or twice.** See [While a folder is open in Dinkus](#while-a-folder-is-open-in-dinkus) and the limits of the method you chose in [Ways of opening](#ways-of-opening). **Open with paths** has the fewest.
- **Dinkus says "Couldn't open the folder".** `openInDinkus.openInFolderWindow` is on and no folder that contains the file is open in Dinkus. Open the folder in Dinkus first, or turn the setting off.
- **A picture whose path starts with a slash is still missing with `openInDinkus.openInFolderWindow` on.** The file did not open in the folder's window. Close the other Dinkus windows, and the file's tab if it is open, then open the file again. See [A tab in the folder's window](#a-tab-in-the-folders-window).
- **A permission panel in Dinkus answers neither button.** This can happen after two panels were up at once. Quit Dinkus and open it again.
- **"The dinkus command-line tool was not found…"** **Open with CLI** needs Dinkus 1.18 or later in the Applications folder. Update Dinkus, or choose another method.
- **Open in Dinkus is missing from the Explorer menu of a Markdown file.** Right-click another file or folder, then the first one again. VS Code sometimes loses track of the item that was right-clicked, and its own entries such as **Reveal in Finder** are missing then too.
- **Nothing happens, or you see another error.** Run **Output: Show Output Channels…** from the Command Palette and choose **Open in Dinkus** to see the log, then [open an issue](https://github.com/cdwilson/open-in-dinkus/issues) with what it shows.

## License

[MIT](LICENSE)
