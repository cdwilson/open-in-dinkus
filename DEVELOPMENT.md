# Developing, testing and publishing

This guide assumes no prior experience with VS Code extensions. Run every command from the root of this repository.

- [How the extension works](#how-the-extension-works)
  - [How Dinkus is asked to open things](#how-dinkus-is-asked-to-open-things)
  - [Pictures and the root folder](#pictures-and-the-root-folder)
- [One-time setup](#one-time-setup)
- [Testing](#testing)
- [Publishing](#publishing)
- [Maintenance](#maintenance)

## How the extension works

A VS Code extension is a folder with a `package.json` (the *manifest*) and some JavaScript. The manifest tells VS Code what the extension adds; the JavaScript runs when one of those additions is used.

| File | Purpose |
| --- | --- |
| `package.json` | The manifest. Declares the **Open in Dinkus** command, the menus it appears in (`contributes.menus`), the six settings, and the Marketplace listing details. |
| `src/extension.ts` | Entry point. Registers the command and handles the user-facing flow: messages, saving, error reporting. |
| `src/targets.ts` | Works out which files and folders a command invocation refers to, which of them Dinkus can open, and which line the cursor is on in each. |
| `src/dinkus.ts` | Asks Dinkus to open them by running one program once: `/usr/bin/open` with the paths, Dinkus's `dinkus` command-line tool, or `/usr/bin/open` with a `dinkus:` URL for each. The `openInDinkus.openMethod` setting chooses which. |
| `src/test/` | Automated tests. |
| `esbuild.js` | Build script. Bundles `src/` into one file, `dist/extension.js`, which is what VS Code loads and what gets published. |
| `release-notes.mjs` | Prints the description for a GitHub release: the section of a version in `CHANGELOG.md`. Not published. |
| `examples/` | Markdown files for trying the extension. Not published. |
| `.vscode/` | Makes F5 work in this repository. Not published. |
| `.github/` | Automated checks, the release workflow, and dependency update settings. |

The `when` conditions in `contributes.menus` control where the command is visible: only on macOS (`isMac`), only for Markdown (`resourceLangId == markdown`), and only for files on the local disk (`resourceScheme == file`). The Explorer entry also accepts folders (`explorerResourceIsFolder`). It is one entry with one position for both, which is what keeps the menu the same whether a file or a folder is right-clicked.

The condition of the Explorer entry is longer than the others, because VS Code can lose track of the item that was right-clicked there. Two cases were seen in VS Code 1.150, and the second also in 1.149. In both, VS Code's own entries go missing from the menu too.

- **The language of one file stays unknown.** VS Code works out `resourceLangId` for the Explorer item that has the focus, and works it out again only when another item gets the focus or the file is opened in an editor. When a window is reloaded, the item that had the focus gets it back before VS Code knows which files are Markdown, so the language of that one file stays unknown, and VS Code's own **Open Preview** is missing from its menu. So the entry also knows a Markdown file by its file extension (`resourceExtname`). The file extensions in the condition are the ones in `MARKDOWN_EXTENSIONS` in `src/targets.ts`, which the command uses for a selection of several items; a test fails when the two lists differ. Going by the name also gives the entry to `.md` files that VS Code gives another language, such as `SKILL.md` and `*.prompt.md`.
- **The details of the item are cleared.** With the **Open Editors** section showing in the Explorer, VS Code replaces or clears the keys that describe the right-clicked item (`resourceScheme`, `resourceExtname` and the rest of that family), and the Explorer does not write them again when the item is the one it described last. The usual way to meet this is a right-click on the empty area below the files, which stands for the workspace folder, while no editor is open: the menu then has no **Reveal in Finder**, and it has **Download…**, which is meant for files that are not on this computer. `explorerResourceIsFolder` is not affected. So for a folder the entry does not look at `resourceScheme`. It asks that the window is not a remote one (`!remoteName`) and not a virtual workspace (`!virtualWorkspace`). In a local window that also holds a folder from another file system, that folder gets the entry, and the command then says that Dinkus cannot open it. `remoteName` is defined by VS Code but is not in its list of when clause contexts; were it to go away, `!remoteName` would be true everywhere and folders in remote windows would get the entry.
- **Not covered.** With **Open Editors** showing, a Markdown file that was opened by a click and then closed has no entry when it is right-clicked next: nothing describes the item, not even its name. VS Code's own **Reveal in Finder** and **Copy Path** are missing then too. Right-clicking another item first brings everything back.

### How Dinkus is asked to open things

The `openInDinkus.openMethod` setting chooses between three ways of handing files and folders to Dinkus. Each is one program, run once for each use of the command by `launchDinkus` in `src/dinkus.ts`.

| Method | What is run | Made by |
| --- | --- | --- |
| `paths`, the default | `/usr/bin/open -b io.textualize.dinkus <paths>` | `buildPathArgs` |
| `cli` | `/Applications/Dinkus.app/Contents/Resources/bin/dinkus [--line <number>] [--read] [--watch] [--tab] -- <paths>` | `buildCliArgs` |
| `url` | `/usr/bin/open -b io.textualize.dinkus <URLs>`, with one `dinkus:` URL for each path | `buildUrlArgs` and `buildOpenUrl` |

**Why three.** None of them does everything.

- **Paths** is what versions up to 0.2.0 did. Being handed a path by `open` is what lets a sandboxed app read a file, so Dinkus never has to ask. A path cannot carry a line, a mode or a request for the folder's window.
- **A URL** carries the line, the mode and the request for the folder's window in the same request as the file. It does not give Dinkus access to the file, so Dinkus asks the user for it.
- **The command-line tool** is Dinkus's own answer to both. It hands over the paths, waits half a second, and then sends a URL with the rest. Dinkus does not ask. Dinkus sometimes takes the URL as a request to open the file again. For a tab in the folder's window the tool sends a file by URL alone, so there Dinkus can ask after all.

**The extension does not work around Dinkus.** It makes one request and leaves the rest to Dinkus. It does not wait for Dinkus's windows, repeat a request, or switch method by itself. Where Dinkus does something unexpected with a request, the README says so under *Ways of opening*, and [What to report to Textualize](#what-to-report-to-textualize) lists it. Keep it that way: a fix in Dinkus removes a note, where a workaround here would have to be found and removed.

What the three have in common, and where they differ:

- **Which Dinkus.** `open -b` names Dinkus by its bundle identifier, so a URL goes to Dinkus whichever app has registered the `dinkus:` scheme. The command-line tool opens things in the app it sits in.
- **The path.** With `paths` it is passed as VS Code gives it. With `cli` and `url`, symbolic links in it are resolved first (`resolvePath`). Dinkus remembers and finds files by the resolved path: a URL with a path that goes through a link made it ask for permission again for a file it already had. Resolving also finds a missing file before anything is run, which matters for the tool, because it creates a file that does not exist.
- **The line** is the cursor's line, counted from 1, in a file that is showing in an editor. It is passed when `openInDinkus.openAtCursorLine` is on and `canPassLine` says the method can carry it. `url` always can, as `&line=` in that file's URL. `cli` can when a single file is opened, as `--line`, because the tool gives the line to the first file only. `paths` cannot.
- **The mode** is passed when `openInDinkus.openMode` is `read` or `watch`: as `&read=1` or `&watch=1` in every URL, or as `--read` or `--watch` to the tool. With `unchanged` nothing is passed. There is no value for Edit mode, because nothing that is sent switches Dinkus back to it. `paths` cannot carry a mode.
- **The folder's window** is asked for when `openInDinkus.openInFolderWindow` is on: as `&tab=1` in the URL of every file, or as `--tab` to the tool when at least one file is opened. A folder is sent as it always is, so `launchDinkus` asks the file system which of the things it was given are folders. The extension does not send the file's folder along: see [Pictures and the root folder](#pictures-and-the-root-folder). `paths` cannot carry the request.
- **Success means handed over.** `open` and the tool return as soon as macOS has passed the request on. The extension cannot see whether Dinkus opens the file, asks about it, or drops it, so the command reports success in all three cases.

Everything below was tried against Dinkus 1.18.0 (32) on macOS 27.3. A count such as "3 of 3" says how often something happened in that many tries. Run through it again when Dinkus changes. A row marked *1.16* was not tried again, and says what Dinkus 1.16.0 did.

Three things about Dinkus decide what a test shows. Check them before starting.

- **The mode a window starts in** is a setting in Dinkus, **Settings > General > Open in**: Edit, Read or Watch. It applies to every new window, also the one Dinkus starts with, whichever method opens the file. The rows below were tried with it on **Edit**. With it on **Watch**, every method opened its files in Watch mode.
- **Dinkus remembers permission for the 20 files and folders in its Recent list, and for no others.** `recent.json` and `bookmarks.json` in its data folder, `~/Library/Containers/io.textualize.dinkus/Data/Library/Application Support/io.textualize.dinkus/`, list the same 20 paths. A file that has dropped off the list is asked about again when it is opened by URL, also one that was first opened by path. A run through these tables opens more than 20 things, so it changes which files Dinkus asks about, and it empties the user's own Recent list.
- **Keep folders for permission tests out of `/tmp`.** Dinkus stored a folder that was allowed in its panel as `/tmp/…`, and files as `/private/tmp/…`, which is also the form the extension sends. So it asked about that folder again in the next run. A folder under the home folder was remembered.

#### Open with paths

- Dinkus did not ask for permission, also for files and folders it had never opened.
- When it was not running, Dinkus started with three files as tabs of one window.
- With a folder window in front of a window of documents, a file from outside the folder opened as a tab in the window of documents (1 run).
- **A file inside a folder that is open in Dinkus opened twice in 2 of 6 tries:** as a tab in the folder's window, and again on its own, in the window of documents or, when there was none, in a new window in front. Its slash-rooted picture showed in the folder's window and not in the other one. In the other 4 tries it opened once, outside the folder's window: as a tab in a window of documents (3), or in a new window when the folder's window was the only one (1). Dinkus 1.16 never added the file to the folder's window.
- Code and configuration files (`.py`, `.json`, `.toml`, `.txt`) opened as tabs, in a text editor with line numbers. A `.mdpack` file opened in a window of its own, laid out like a folder.

#### Open with CLI

The tool is a shell script. Given `--line`, `--read`, `--watch` or `--tab`, it runs `open -a <the Dinkus it sits in> <paths>`, sleeps for half a second, and then runs `open` again with a URL of the kind described under [Open with URL](#open-with-url), once for each path that gets a line or one of the other three. The line goes to the first file only, and the others to every path, folders too. With `--tab` the files are left out of the first `open` and travel by URL alone. Without an option it hands over the paths and nothing else, which is the same as **Open with paths**. A run took about 0.8 seconds with an option and 0.1 seconds without. The extension never passes `--wait`.

| What was tried | What Dinkus did |
| --- | --- |
| Files that it had never opened: one file with a line, three files at once, and a folder | Opened them with no permission panel: the three files as tabs, the folder in a folder window. |
| Not running, one file with a line | Started with the line in view in 17 of 17 starts, spread over four batches. The line sits a third of the way down the window, or lower when it is near the end of the file. Dinkus 1.16 started at the top of the file. |
| Not running, one file with a line and `--read` | Started in Read mode, with the line in view (1 start). |
| Not running, one file with a line and `--watch` | Started in Watch mode, at the line (1 start). |
| Running in Edit mode, one file with a line | Opened the file as a new tab, or switched to the tab it was in, with the line in view. |
| One file with a line and `--read`, into a window in Edit mode | Switched the window to Read mode and went to the line (1 of 1). |
| One file with a line and `--read`, into a window that was already in Read mode | Went to the line: for a file that was open already, for one that was not, and for a line without `--read`, 1 run each. Dinkus 1.16 opened the file at the top. |
| One file with a line and `--watch`, into a window in Read mode | Switched the window to Watch mode and went to the line. A second file that was open already went to its line too. |
| A folder with `--read`, not running | Started with one folder window, in Read mode, 2 of 2. |
| A folder with `--read`, running, the folder not open yet | Opened two folder windows for it, 2 of 2: one in Read mode, and one in the mode a window starts in. |
| A folder that is open in the only window, asked for again with `--read` and without | Stayed one window. |
| One file with a line, while four folder windows were open | Opened the file in two new windows, and in two more when it was asked for again. A file inside one of the open folders opened as a tab in that folder's window and in two new windows as well. |
| A code file with a line | Opened it at the top, 3 of 3. The line is not applied to a file that is not Markdown. |

The tool's path is fixed in `DINKUS_CLI`. When nothing is there, `launchDinkus` reports that the tool was not found and names the path. This is the one limit of the method that belongs to the extension and not to Dinkus: a Dinkus that is not in `/Applications` is not found.

The tool reads two environment variables that are meant for its own development, `DINKUS_APP` and `DINKUS_STATE_DIR`. The first points it at another app. The extension starts it with a short fixed list of variables (`ENV_ALLOWLIST`), so neither can reach it from VS Code's environment.

Since Dinkus 1.18, `mcp` as the first argument makes the tool start another program. The extension's arguments begin with an option or with `--`, so no path can be taken for it.

#### Open with URL

Dinkus 1.15 added a URL scheme for other programs: `dinkus://open?path=<absolute path>&line=<number>&read=1`, where `line` and `read` are optional. Dinkus 1.18 added `watch=1` and `tab=1`. One use of the command is one run of `open`, with a URL for each file or folder:

```sh
/usr/bin/open -b io.textualize.dinkus 'dinkus://open?path=%2FUsers%2Fyou%2Fnotes.md&line=12&read=1'
```

**The permission panel.** For a file that is not in its Recent list, Dinkus shows an open panel that says "Dinkus needs your permission to open …", with the file selected, and opens the file when the user chooses **Open**. Files under `/private/tmp` are asked about like any other.

| What was tried | What Dinkus did |
| --- | --- |
| A file it was allowed earlier, also in an earlier run of Dinkus | Opened it with no panel while the file was in the Recent list. Asked again about two files that had dropped off the list: one it had been allowed, and one it had opened by path. |
| A file it had opened by path or with the tool just before | Opened it with no panel. |
| The same file after it was replaced by a new one of the same name | Opened it with no panel (1 run, with the file open in a tab). |
| **Cancel** in the panel | Opened nothing and showed nothing. |
| Three files it had never opened, in one run of `open` | Asked about the first, opened it, and dropped the other two (1 run). |
| A file it had opened before and a folder it had not, in one run of `open` | Opened the file, asked about the folder, and opened it. |
| A second file it had never opened, in a second run of `open`, while the panel for the first was up | With one window open, dropped it (1 run). With two windows open, showed a second panel, on the other window (1 run). After **Open** in both panels both files were open, and the first panel stayed on the screen and answered neither **Cancel** nor **Open** until Dinkus was quit. A file it had opened before opened at once, behind the panel. |
| A folder it had never opened | Asked in the same way, then opened a folder window. |
| A folder it was allowed in an earlier run | Opened it with no panel, 3 of 3, while the folder was in the Recent list. |
| A file inside a folder that is open in Dinkus | Opened it with no panel, also a file that had never been opened. It opened in a window of documents or in a new window, and not in the folder's window. |
| A new file inside a folder allowed in an earlier run, with the folder not open | Asked. |
| A path that does not exist | *1.16:* showed an alert, "… could not be found." The extension checks first and reports it itself. |

**Where the file opens, and the line.**

| State of Dinkus | What a URL for a file did |
| --- | --- |
| Not running | Dinkus started with the file in a tab and the line in view, in 3 of 3 starts. *1.16:* the same in 10 of 10 starts, one of them with a file of 20,000 lines, which took 22 seconds to appear. |
| Not running, two files in one run of `open` | Both opened as tabs of one window (1 start). |
| Not running, a second file sent half a second after the first | Both opened as tabs of one window (1 start). |
| Running, with a window of documents | Opened the file as a new tab, or switched to the tab it was already in, with the line in view. Asked for twice within 0.2 seconds, the file opened once. |
| Running, with a folder window in front of a window of documents | The same, in the window of documents, which stayed behind the folder window, in 4 of 5 requests. The fifth, for a file that was open in that window already, opened it a second time in a new window. Another file, sent while a panel was up on the window of documents, opened in a new window. |
| Started on a folder, so its first window is a folder window | Opened each file in a new window, also a file that is inside that folder: three files, three windows, over two starts. A file that was open already was opened again. Of 5 such requests, 3 opened one more window for it, 1 added it as a tab to another window, which stayed behind, and 1 opened no window. |
| A file that is open in two or more windows, asked for again with a line | Of 5 requests, 1 went to the oldest window that had the file, 1 to the newest, 1 added the file as a tab to a window that did not have it, and 2 opened a new window for it. A folder window was open each time. A window that took the file from behind stayed behind. |
| A folder that is open already | Stayed one window when the folder's window was the only one. Opened a second folder window for it when a window of documents was in front (1 run each). |

So with a folder window open, where a file lands varies from one request to the next, and the same request can add a window each time it is sent. Two or more windows of documents without a folder window were not tried.

#### Read mode and Watch mode

This is the same for `cli` and `url`, because the tool sends the same URL. Watch mode is new in Dinkus 1.18: its documents follow the file on disk and cannot be edited.

- **Nothing that is sent switches a window back to Edit mode.** Tried on a file that was open, from Read mode and from Watch mode: a URL without a mode, `read=0`, `watch=0`, `edit=1`, `edit=0` and `mode=edit`, and the tool without an option. Only the **Edit | Read | Watch** switch in Dinkus does. A new window is in Edit mode when **Open in** is set to Edit.
- `read=1` switched a window from Edit or Watch mode to Read mode, and `watch=1` from Edit or Read mode to Watch mode. With both in one URL the window went to Watch mode.
- The mode belongs to the window, not to the one document: its other tabs showed in the same mode, and a file opened into it later did too. A second Dinkus window kept its own mode.
- A folder's URL takes the modes too. `read=1` started Dinkus on a folder in Read mode, and `watch=1` then switched that window to Watch mode. Dinkus 1.16 ignored `read=1` for a folder.
- **The line was right on the request that asked for it,** in Read mode and in Watch mode, for a file that was open already: 10 of 10, by URL and with the tool. Dinkus 1.16 showed the line one request late in Read mode.
- A line near the end of a file cannot come a third of the way down the window. The view then stops at the end of the file.
- In a text file that is not Markdown, `read=1` switched the window and the view stayed at the top.

#### Many requests in a short time

The tests that drive Dinkus used to send six requests within about two seconds, starting with Dinkus not running. With Dinkus 1.16, 1 of 2 such runs ended with the text of `sample.md` under the tab named `lines.md`, and the tests have waited three seconds after each request since then (`letDinkusSettle` in `src/test/extension.test.ts`).

With Dinkus 1.18 the same six requests, sent by hand in 1.3 seconds with no wait, came out right in 4 of 4 runs: one window with the four files as tabs, `lines.md` in front in Read mode at its line, and the folder window in front of it. Only the tab in front can be checked from outside, so the wait stays.

#### A file as a tab in its folder's window

Dinkus 1.18 added `tab=1` to the URL and `--tab` to the tool: the file opens as a tab in the window of its folder, and not on its own. The extension sends it for a file when `openInDinkus.openInFolderWindow` is on, and never sends the folder along. These rows were tried by hand, with `examples/image-paths/images.md` and copies of the `examples` folder, because a folder is what gives the slash-rooted picture its root: see [Pictures and the root folder](#pictures-and-the-root-folder).

| State of Dinkus | What was sent | What Dinkus did |
| --- | --- | --- |
| A folder that contains the file is open, in the only window | The file, with `--tab` or with `tab=1` | Opened it as a tab in that folder's window, with no panel and no other window, 5 of 5. All three pictures showed. The folder can be the file's own or one further up. Two files at once both became tabs, and a line arrived. |
| A folder that contains the file is open, and a window of documents as well | The file, with `--tab` or with `tab=1` | The first file went to the window of documents, in 4 of 4 starts, whether that window was the older or the newer of the two. Dinkus turned it into a folder window for the file's own folder, with that folder in its side pane and its earlier tabs kept, and added the file as a tab. There was no panel. For `image-paths/images.md` that folder is `image-paths` and not the `examples` folder that was open, so the slash-rooted picture stayed missing (1 start). For a file at the top of `examples` it is `examples` (3 starts). Of 9 files sent after such a file, 4 opened in the first folder window and 5 in the new one, and the slash-rooted picture showed in both. |
| The folder's window and a window of documents open, and the file already a tab in the window of documents | The file, with `--tab` or with `tab=1` | Switched to that tab in 3 of 4 requests. The window stayed a window of documents, and the slash-rooted picture stayed missing. The fourth request opened the file in the folder's window as well. |
| The folder open in two windows, and three windows of documents | Four files, each with `tab=1` | Two opened in a folder window, one in each. Two opened in the oldest window, a window of documents. Whether that window turned into a folder window was not looked at. |
| Not running, and the file's folder never opened | The file, with `--tab` | Asked for permission for the file. After **Open** it showed an alert, "Couldn't open the folder: Failed to read … Operation not permitted", and after that it opened the file in a window with an empty folder pane, with no picture showing. |
| Not running, and the file's folder in the Recent list but not open | The file, with `--tab` | The same panel and the same alert. A folder that Dinkus remembers is not enough. |
| Not running | The folder and the file in one run of the tool, with `--tab` | Started with one window: the folder as its root and the file as a tab, all three pictures showing, and no panel, 2 of 2. Two more such runs for other files of the folder added tabs and no window. |
| Not running, and the folder in the Recent list | One run of `open` with a URL for the folder and a URL with `tab=1` for the file | The same, with no panel (1 start). |
| Running with a window of documents, the folder not open | The folder and the file in one run of the tool, with `--tab` | Opened two folder windows, and the file as a tab in the window of documents. The same run again opened a third folder window. |
| Running with a window of documents, the folder not open | One run of `open` with a URL for the folder and a URL with `tab=1` for the file | Opened one folder window, and the file as a tab in the window of documents. The same run again opened a second folder window. |
| The folder open, and a window of documents in front of it | The folder and the file in one run of the tool, with `--tab` | Opened a second, empty window for the folder, and turned the window of documents into a view of the folder with the file as a tab. |

With `--tab` the tool does not hand the file over by path, so nothing gives Dinkus access to it: that is where the panel in the rows that start with "Not running, and the file's folder" comes from, with the method that otherwise never asks. A request that arrived while the alert was up was dropped.

Dinkus's release notes say where the file should go: to "the window that has the folder open, else the folder is opened first, in the front window when it has no folder". The second row is not that. The folder's window was open, and the first file went to the window of documents, which got the file's own folder and not the one that was open.

#### Other things seen

- **Text files.** Dinkus 1.18 opens code and configuration files, by every method. Its `Info.plist` still names only `.md`, `.markdown` and `.mdpack` as its document types. The line is not applied to them.
- **`dinkus mcp`.** The bridge it starts, `Contents/Resources/bin/dinkus-mcp`, stopped with a trap in the start-up code of the App Sandbox (`_libsecinit_appsandbox`) every time it was started from a terminal, 4 of 4. The extension does not use it.
- **An alert stops Dinkus from quitting.** While one is up, `osascript -e 'tell application id "io.textualize.dinkus" to quit'` fails with "User canceled", and requests wait or are dropped.

#### What to report to Textualize

These are the things Dinkus 1.18 does that the README warns users about, under *Ways of opening* and *Pictures in your documents*. Each needs a change in Dinkus and not here. When one is fixed, take out the note about it in the README and, where there is one, in the descriptions of the settings in `package.json`.

| What Dinkus does | Seen with |
| --- | --- |
| While a folder window is open, a request for a file is taken by a window that varies from one request to the next. The file can open behind the front window, as a new tab in a window that does not have it although another one does, or once more in a new window. | CLI and URL |
| A file inside a folder that is open sometimes opens twice: as a tab in the folder's window, and again on its own. | Paths, in 2 of 6 tries |
| The tool takes one line, for the first file, so several files cannot each open at their line. | CLI |
| `--read` with a folder opens the folder in two windows when Dinkus is running and the folder is not open yet. | CLI |
| A folder that is open already gets a second window when a window of documents is in front. | URL |
| A URL gives no access to its file, so Dinkus has to ask the user. | URL |
| Permission is remembered for the 20 items of the Recent list, and for no others. | URL |
| Of several files that need permission, in one request, Dinkus asks about the first and drops the rest. | URL |
| A request that needs permission while a permission panel is up is dropped, or raises a second panel. After two panels, the first stayed on the screen and answered nothing until Dinkus was quit. | URL |
| A folder that was allowed earlier does not cover the files inside it once it is closed. | URL |
| Nothing that is sent switches a window back to Edit mode. | CLI and URL |
| With `tab=1`, a file whose folder is not open is asked about, and Dinkus then cannot read the folder ("Operation not permitted"). A folder in its Recent list makes no difference. | CLI and URL |
| With `tab=1`, a file that is already open in a window of documents stays there, and that window does not get the folder. | CLI and URL |
| With `tab=1`, the folder's window open and a window of documents beside it, the first file goes to the window of documents, which turns into a window of the file's own folder. A slash-rooted picture of a file in a subfolder then has the wrong root. Dinkus's release notes say the file goes to the window that has the folder open. | CLI and URL |

Dinkus 1.18 fixed three things that were on this list for 1.16: the line that was lost when the tool had to start Dinkus, the line that arrived one request late in Read mode, and `--read` opening a folder twice when Dinkus was not running. A fourth, one file's text under another file's tab after six quick requests, was not seen again in 4 runs.

Two more things were seen that the README does not mention, because the extension does not meet them: `dinkus mcp` stops at start when it is run from a terminal, and the line is not applied to a file that is not Markdown. Both are under [Other things seen](#other-things-seen).

### Pictures and the root folder

Dinkus opens things in one of two ways: a *folder* (File > Open Folder…), or a document *on its own*. Only a folder gives Dinkus a root, which it needs to resolve picture paths that start with a slash, such as `/assets/a.png`.

Every method opens a file as a document on its own, unless Dinkus is asked for a tab in the folder's window. Tested against Dinkus 1.18.0, where a row does not say otherwise:

| What is sent | What Dinkus does |
| --- | --- |
| The file (what the extension does) | Opens the document on its own. It then asks for access to the folder that holds the file's relative pictures, and with **Not Now** none of them show. Slash-rooted pictures are not shown, and Dinkus does not ask about them. |
| The folder, then a file inside it | Opens a folder window, and the document on its own in another window. There, relative pictures show without a question and slash-rooted ones do not. By path, the file became a tab in the folder's window as well in 2 of 6 tries, and in that tab every picture showed. |
| The same folder twice | *1.16:* two folder windows. Dinkus 1.18 kept one window when the folder's window was the only one, and opened a second one, by URL, when a window of documents was in front. |
| The file with `tab=1`, while a folder that contains it is open in the only window (what the extension does with `openInDinkus.openInFolderWindow` on) | Opens the file as a tab in that window. Relative and slash-rooted pictures show, without a question. |
| The file with `tab=1`, while such a folder is open and a window of documents as well | Mostly opens the file in the window of documents, and gives that window the file's own folder as its root. A slash-rooted picture shows only when that is the folder its path counts from. |
| The file with `tab=1`, while it is already open on its own | Mostly switches to the tab it is in. Slash-rooted pictures stay missing. |
| The file with `tab=1`, while no such folder is open | Asks about the file, cannot read its folder, and opens the document in a window with an empty folder pane. Slash-rooted pictures do not show. |
| The folder and the file with `tab=1`, in one request | Not running, Dinkus starts with one window and every picture shows. Running, it opens extra folder windows, and one more each time. |

The first row was tried by path with Dinkus 1.18, and with each method with Dinkus 1.16. The last five are set out under [A file as a tab in its folder's window](#a-file-as-a-tab-in-its-folders-window).

So sending the workspace folder along with the file leaves extra windows behind, with `tab=1` or without it. That is why the extension sends only the file, and leaves it to the user to open the folder in Dinkus, by right-clicking it in the Explorer. Dinkus then opens a folder window with that folder as its root.

Two things are still missing in Dinkus: access to a folder that is not open, and the file going to the folder's window whatever else is open. With both, `tab=1` would work for a file alone. It is in the list under [What to report to Textualize](#what-to-report-to-textualize). `examples/image-paths/images.md` is the test case.

## One-time setup

1. Install [Node.js](https://nodejs.org/) 24.5 or later. The tool that runs the tests inside VS Code, `@vscode/test-electron`, needs it.
2. Install the build tools:

   ```sh
   npm install
   ```

3. Open this folder in VS Code. It may offer to install two recommended extensions, *ESLint* and *Extension Test Runner*. Both are optional conveniences; nothing below depends on them.

## Testing

There are three levels. Do the first while developing, and all three before a release.

### 1. Try it live with F5

1. Open this folder in VS Code and press **F5** (or choose **Run > Start Debugging**).
2. A second VS Code window opens, titled **[Extension Development Host]**, with the `examples` folder open. This window has your working copy of the extension loaded. Your normal VS Code setup is not affected.

   Your other installed extensions run in that window too, and their warnings appear in the **Debug Console** alongside anything from this extension. To leave them out, pick **Run Extension (other extensions off)** from the dropdown at the top of the **Run and Debug** view before pressing F5.
3. In that window, check each of these opens the file in Dinkus. Check first that **Open in Dinkus: Open Method** in Settings is **Open with paths**, which is the default. With this method Dinkus opens every file and folder without asking for permission.

   - [ ] Explorer: right-click `sample.md` > **Open in Dinkus**.
   - [ ] Explorer: right-click the file named `tricky $(name) & 'quotes'.md` > **Open in Dinkus**. It should open normally despite its name.
   - [ ] Explorer: select both files (Cmd-click), right-click one > **Open in Dinkus**. Both should open.
   - [ ] Explorer: right-click the `image-paths` folder > **Open in Dinkus**. Dinkus should open a folder window with `image-paths` as its root. Close that window in Dinkus before going on: while a folder window is open, files can open behind it, in a new window, or twice.
   - [ ] Explorer: select `sample.md`, the `assets` folder and `assets/a.png` (Cmd-click), right-click `sample.md` > **Open in Dinkus**. The file and the folder should open, and the picture should not. Close the folder window again.
   - [ ] Explorer: in the menus for `sample.md` and for the `assets` folder, **Open in Dinkus** should be the last entry of the first section, directly below **Open in Integrated Terminal**.
   - [ ] Open `sample.md`, right-click inside the editor > **Open in Dinkus**.
   - [ ] Click the Dinkus button (three asterisks) at the top right of the editor. Check it is visible in both a light and a dark theme.
   - [ ] Right-click the editor's tab > **Open in Dinkus**.
   - [ ] Press Cmd+Shift+P and run **Open in Dinkus**.
   - [ ] Type something in `sample.md` without saving, then open it in Dinkus. The file should be saved and Dinkus should show the new text.
   - [ ] Open `image-paths/images.md` in Dinkus. Dinkus should ask for access to the `examples` folder; after **Allow…**, pictures B and C should appear. Picture A, whose path starts with a slash, is expected to stay missing: see [Pictures and the root folder](#pictures-and-the-root-folder).
   - [ ] Open `lines.md` in Dinkus. It should open. This method passes no line, so the caret can be anywhere.

4. Check the two experimental methods. Both depend on how Dinkus behaves, so some of these steps say what Dinkus 1.18 does, which is not always what you would want. If Dinkus does better than a step says, it has changed: update the README and [How Dinkus is asked to open things](#how-dinkus-is-asked-to-open-things).

   The settings you change in the Extension Development Host are your own VS Code settings, so set each one back as the steps say.

   Set **Open Method** to **Open with CLI (experimental)**. Have Dinkus running, in Edit mode, with no folder window open.

   - [ ] Open `lines.md`, put the cursor on line 101 and open it in Dinkus. The caret should be on "This is line 101." Put the cursor on line 31 and open it again: the caret should move there, in the same tab.
   - [ ] Explorer: select `sample.md` and `lines.md` (Cmd-click), right-click one > **Open in Dinkus**. Both should open, with no permission panel. No line is passed when several files are opened.
   - [ ] Quit Dinkus, put the cursor on line 61 and open `lines.md` in Dinkus once more. Dinkus should start with the file in one tab and "This is line 61." in view.
   - [ ] In Settings, set **Open in Dinkus: Open Mode** to **Read mode**. Put the cursor on line 21 and open `lines.md` in Dinkus. **Read** should be selected in Dinkus's title bar, with "This is line 21." in view.
   - [ ] Set **Open Mode** to **Watch mode**. Put the cursor on line 81 and open `lines.md` again. **Watch** should be selected, with "This is line 81." in view. Set **Open Mode** back to **Leave unchanged** and open the file once more: Dinkus stays in Watch mode, because the setting does not switch it back. Choose **Edit** in Dinkus.

   Set **Open Method** to **Open with URL (experimental)**.

   - [ ] Quit Dinkus. In the Explorer, copy `sample.md` and paste it (Cmd+C, Cmd+V), which makes `sample copy.md`. Open the copy in Dinkus. Dinkus should start and show a panel that says "Dinkus needs your permission to open “sample copy.md”", with the file selected. Choose **Open**: the file should open. Open it once more: Dinkus should not ask again. Close its tab in Dinkus and delete the copy.
   - [ ] Open `lines.md`, put the cursor on line 101 and open it in Dinkus. There should be no panel, because Dinkus has opened this file before. The caret should be on "This is line 101." Put the cursor on line 31 and open it again: the caret should move there, in the same tab.
   - [ ] Quit Dinkus, put the cursor on line 71 and open `lines.md` in Dinkus once more. Dinkus should start with the file in one tab and the caret on "This is line 71."
   - [ ] In Settings, turn off **Open in Dinkus: Open At Cursor Line**. Put the cursor on line 91 and open `lines.md` in Dinkus. The caret should stay where it was. Turn the setting on again.
   - [ ] In Settings, set **Open in Dinkus: Open Mode** to **Read mode**. Put the cursor on line 41 and open `lines.md` in Dinkus. **Read** should be selected in Dinkus's title bar, with "This is line 41." in view. Put the cursor on line 111 and open it again: the view should move to "This is line 111." Set **Open Mode** back to **Leave unchanged**, and choose **Edit** in Dinkus.
   - [ ] Quit Dinkus. In the Explorer, right-click the empty area below the files > **Open in Dinkus**. That stands for the `examples` folder: Dinkus should start with a folder window for it, and no other window. If Dinkus asks about the folder, choose **Open**. In Settings, turn on **Open in Dinkus: Open In Folder Window**, then open `image-paths/images.md` in Dinkus. It should open as a tab in the folder's window, with no panel, and all three pictures should show, picture A too. Turn the setting off again and close the folder window in Dinkus.

   Set **Open Method** back to **Open with paths**.

5. Check the things that should *not* happen:

   - [ ] Create a non-Markdown file (for example `notes.txt`). It should have no **Open in Dinkus** entry and no title bar button.
   - [ ] Press Cmd+N for a new untitled file and set its language to Markdown. The menu entries should not appear, because the file is not on disk yet.
   - [ ] In Settings, turn off **Open in Dinkus: Show Editor Title Button**. The button should disappear and the menu entries remain.

6. After changing code, press Cmd+R in the Extension Development Host window to reload it with the new build. Breakpoints set in `src/` in the first window work. To see the extension's log, run **Output: Show Output Channels…** in the development host and pick **Open in Dinkus**. Each use of the command is logged with the method it used.

### 2. Run the automated tests

```sh
npm test
```

This type-checks and lints the code, builds it, downloads a private copy of VS Code into `.vscode-test/` (first run only, about 370 MB), and runs the tests inside it. A VS Code window flashes open and closes. Dinkus is not started.

To also run the eight tests that really start Dinkus, quit Dinkus and run:

```sh
npm run test:dinkus
```

In order, they open:

1. three example files at once (`sample.md`, the file with the tricky name, and `lines.md`) with paths,
2. the same three with the command-line tool,
3. the same three with URLs,
4. `lines.md` with the cursor on line 101, with the command-line tool,
5. `lines.md` with the cursor on line 61 and in Read mode, with a URL,
6. `lines.md` with the cursor on line 31 and in Watch mode, with the command-line tool,
7. the `examples` folder, with paths,
8. `image-paths/images.md` as a tab in its folder's window, with the command-line tool.

Each test but the last waits three seconds after its request, so the run takes about 25 seconds. Without the wait Dinkus mixed up its tabs: see [Many requests in a short time](#many-requests-in-a-short-time).

Dinkus should not ask for permission. Each test that uses URLs comes after one that opens the same files by path, and Dinkus does not ask about a file it has opened before. The last test comes after the folder for the same reason: for a tab in the folder's window the tool sends the file by URL alone. If a panel appears all the same, choose **Open** and run the tests again: the tests cannot answer it, and requests that arrive while it is up can be lost.

Each test passes when its request has been handed over. It cannot see inside Dinkus, so look yourself. Expect a window with the four files as tabs, in Watch mode, where `lines.md` went to "This is line 31.", and a folder window for `examples` in front of it. `images.md` should be the tab in front. With Dinkus 1.18 the last test puts it in the window of documents and not in the folder's window, and that window gets a folder pane for `image-paths`. Pictures B and C then show and picture A does not, because `image-paths` is not the folder its path counts from: see [A file as a tab in its folder's window](#a-file-as-a-tab-in-its-folders-window). The F5 checklist above has the case in which all three show. Choose **Edit** in Dinkus's title bar afterwards.

### 3. Install the packaged extension

This tests the exact file you would publish.

```sh
npm run vsix
code --install-extension open-in-dinkus-0.1.0.vsix
```

`npm run vsix` creates `open-in-dinkus-<version>.vsix` and lists the files inside it. The links in its README lead to the tag of that version on GitHub, so they work once the version is tagged and pushed. Check the list of files: it should contain only `package.json`, `readme.md`, `changelog.md`, `LICENSE.txt`, `dist/extension.js`, and three files in `images/`: `icon.png`, `dinkus-light.svg` and `dinkus-dark.svg`.

Then reload VS Code (**Developer: Reload Window**) and use the extension for real work for a while. If you still have the Typora Open extension installed, both will show their own menu entries; disable it if you want to compare cleanly.

To remove the test install:

```sh
code --uninstall-extension cdwilson.open-in-dinkus
```

If the `code` command is not found, run **Shell Command: Install 'code' command in PATH** from the Command Palette, or install the file from the Extensions view: **…** menu > **Install from VSIX…**.

## Publishing

Extensions are published to the [Visual Studio Marketplace](https://marketplace.visualstudio.com/vscode) under a *publisher*. This extension's publisher ID is `cdwilson` (the `publisher` field in `package.json`), so its full ID is `cdwilson.open-in-dinkus`.

A publisher also has a display name, which is what the Marketplace and the Extensions view of VS Code show next to the extension. For this extension it is **Chris Wilson**. The display name is set on the publisher's Marketplace profile, not in `package.json`, so an extension installed from a local `.vsix` shows `cdwilson` instead.

Every version also goes to [Open VSX](https://open-vsx.org/). VS Code forks such as Cursor, Windsurf and VSCodium cannot use Microsoft's Marketplace, and install from Open VSX instead. Open VSX calls a publisher a *namespace* and takes its name from the same `publisher` field, so the extension is `cdwilson.open-in-dinkus` there too.

> **About older tutorials.** Many guides tell you to create an Azure DevOps Personal Access Token and run `vsce login` and `vsce publish`. Microsoft retires those tokens on **December 1, 2026**, so this guide does not use them. The two ways of publishing to the Marketplace below need no token: uploading through the website, and publishing from GitHub Actions with Trusted Publishing.

### Before the first release

1. **Commit and push the code** so the repository matches what you are about to publish. The Marketplace page links to it, and images and links in the README resolve against it.

2. **Create the publisher.**
   1. Go to <https://marketplace.visualstudio.com/manage> and sign in with a Microsoft account. A personal account works; create one if needed.
   2. Select **Create publisher**.
   3. Set **ID** to `cdwilson`. It must match `package.json` exactly and can never be changed. If the ID is taken, choose another and change `publisher` in `package.json` and `EXTENSION_ID` in `src/test/extension.test.ts` to match.
   4. Set **Name** to `Chris Wilson`, then select **Create**. This is the display name shown to users. Unlike the ID, it can be changed later from the publisher's details page.

3. **Turn on two GitHub security settings** for the repository, under **Settings > Advanced Security** (named *Code security* on some accounts):
   - **Private vulnerability reporting**, which `SECURITY.md` tells reporters to use.
   - **Dependabot alerts**, which notify you about vulnerable build tools.

### First release: upload through the website

Publishing the first version by hand is the simplest way to confirm that the publisher and listing are right.

1. Run all three levels of [testing](#testing).
2. Build the package:

   ```sh
   npm run vsix
   ```

3. Go to <https://marketplace.visualstudio.com/manage>, choose the `cdwilson` publisher, and select **New extension > Visual Studio Code**.
4. Drag in `open-in-dinkus-0.1.0.vsix` and select **Upload**.
5. The Marketplace verifies the upload, which usually takes a few minutes. When the status shows as verified, the extension is live at <https://marketplace.visualstudio.com/items?itemName=cdwilson.open-in-dinkus> and can be found in the Extensions view of VS Code.
6. Tag the release so the repository records what was published:

   ```sh
   git tag v0.1.0
   git push origin v0.1.0
   ```

### Set up automated releases (one time)

`.github/workflows/publish.yml` publishes to the Marketplace and to Open VSX whenever you publish a GitHub release. It signs in to each with *Trusted Publishing*: GitHub proves to the registry which repository and workflow is running, so no secret is stored anywhere. You tell each registry once which workflow to trust. This section is the Marketplace's half, and [Set up Open VSX](#set-up-open-vsx-one-time) is the other.

1. Go to <https://marketplace.visualstudio.com/manage> and open the `cdwilson` publisher.
2. Select **Trusted Publishing**, then expand **Create**.
3. Fill in:

   | Field | Value |
   | --- | --- |
   | Policy name | `Release workflow` |
   | Repository owner | `cdwilson` |
   | Repository | `open-in-dinkus` |
   | Workflow | `publish.yml` |
   | Environment | leave empty |

4. Select **Create**.

Do not rename `publish.yml` afterwards; the Marketplace policy and the Open VSX registration both identify the workflow by that file name.

This setup is done for this repository: the workflow published release `0.2.0` and pre-release `0.3.0` to the Marketplace. The steps stay here in case the policy has to be made again, for example after the repository is renamed. If a run fails, the manual upload below still works. Microsoft's documentation does not say whether a brand-new extension can be created through Trusted Publishing, which is why the first release is done by hand.

### Set up Open VSX (one time)

Open VSX has its own [Trusted Publishing](https://github.com/eclipse-openvsx/openvsx/wiki/Trusted-Publishing), but it cannot be the first thing you set up. A trusted publisher is registered for an extension that already has a version on Open VSX, and only an owner of its namespace can register one. So the first versions go up by hand with an access token, and the token is deleted once the workflow can publish.

This setup is done for this repository: `0.2.0` and `0.3.0` went up by hand, and the workflow published pre-release `0.3.1` to Open VSX with Trusted Publishing. The steps stay here in case the registration has to be made again, for example after the repository is renamed. While the registration of step 7 is missing, the **Publish to Open VSX** step of the workflow fails, after the Marketplace has the version. [When the publish workflow fails](#when-the-publish-workflow-fails) says how to finish such a run.

1. Create an [Eclipse account](https://accounts.eclipse.org/user/register), entering your GitHub username in the form.
2. Sign in at <https://open-vsx.org> with GitHub. Under **Settings > Profile**, select **Log in with Eclipse**, then read and accept the Publisher Agreement.
3. Under **Settings > Access Tokens**, generate a token. Give it any description, leave **Namespace** and **Extension** empty, and leave **Publishing only** unticked: the namespace does not exist yet, and a publishing-only token cannot create one. Copy the token. It is shown only once. Give it to the terminal that you will use for the next two steps:

   ```sh
   read -rs OVSX_PAT && export OVSX_PAT
   ```

   Run the command first. The terminal then waits without showing anything: paste the token and press Return. Nothing appears when you paste. `echo ${#OVSX_PAT}` prints the length of the token, which shows that it arrived.

   `ovsx` reads the token from that variable, in this terminal only. Entered this way it is not shown, does not land in the shell history, and is not saved anywhere.

4. Create the namespace:

   ```sh
   npx ovsx create-namespace cdwilson
   ```

   Spell it exactly as `publisher` in `package.json`, capitals included. Trusted Publishing compares the two letter for letter.

5. Publish the versions that people can install today: the release, and the pre-release if its number is higher. When this was set up, those were `0.2.0` and `0.3.0`. Take each file from the Marketplace, so that Open VSX gets exactly the file the Marketplace has:

   ```sh
   for version in 0.2.0 0.3.0; do
     curl --fail --location --compressed --output "open-in-dinkus-$version.vsix" \
       "https://marketplace.visualstudio.com/_apis/public/gallery/publishers/cdwilson/vsextensions/open-in-dinkus/$version/vspackage" &&
       npx ovsx publish "open-in-dinkus-$version.vsix"
   done
   ```

   The pre-release mark is inside the file, so `0.3.0` arrives as a pre-release without an option that says so. <https://open-vsx.org/extension/cdwilson/open-in-dinkus> should now show the extension.

6. Claim the namespace. Creating it made you a *contributor*, who can publish with a token but cannot register a trusted publisher. Open an issue at <https://github.com/EclipseFdn/open-vsx.org/issues/new/choose> with the **Claim namespace ownership** template. Its first option fits: `cdwilson` is also a publisher on the Visual Studio Marketplace, with an extension whose `package.json` names a repository that belongs to the GitHub account making the request. The Eclipse Foundation's staff handle these issues by hand, and nothing says how long that takes. Until they grant it, the extension's page on Open VSX warns that the namespace is unverified.

7. When you are an owner, register the workflow. At <https://open-vsx.org/user-settings/trusted-publishers>, choose the namespace `cdwilson`, add a trusted publisher of the kind **GitHub Actions**, and fill in:

   | Field | Value |
   | --- | --- |
   | Extension | `open-in-dinkus` |
   | Organization or User name | `cdwilson` |
   | Repository name | `open-in-dinkus` |
   | Workflow filename | `publish.yml` |
   | Environment name | leave empty |

8. Delete the token under **Settings > Access Tokens**, and run `unset OVSX_PAT`. Nothing needs a token from here on. Then change the note at the top of this section to say that the setup is done.

The registration is not tied to a branch or a tag: every run of `publish.yml` in this repository may publish the extension. A registration cannot be edited, only deleted and made again, which is what to do when the repository is renamed or moved. It stops working, without being deleted, while Open VSX has no version of the extension at all.

### Version numbers

The Marketplace keeps two channels for one extension. A *release* goes to everyone. A *pre-release* goes only to people who choose **Install Pre-Release Version** or **Switch to Pre-Release Version** on the extension's page in VS Code.

Both channels use plain `major.minor.patch` numbers. The Marketplace does not accept a number such as `0.3.0-beta.1`, and a pre-release and a release cannot share a number. This extension follows the convention that the VS Code documentation recommends:

| Channel | Minor number | Examples |
| --- | --- | --- |
| Release | Even | `0.2.0`, `0.2.1`, `0.4.0` |
| Pre-release | Odd | `0.3.0`, `0.3.1`, `0.5.0` |

VS Code updates each person to the highest number their channel allows. People on pre-release `0.3.1` therefore stay on it when a fix goes out as release `0.2.1`, and move to release `0.4.0` when that comes out. They get the next pre-release, `0.5.0`, without choosing it again.

The publish workflow holds to the convention. It refuses an odd minor number for a release and an even one for a pre-release, so forgetting to mark a GitHub release as a pre-release cannot send a pre-release to everyone.

Open VSX keeps the same two kinds of version. What makes a version a pre-release is a mark inside the `.vsix` file. Open VSX reads the mark there and hands it on to the editor with every version, as the Marketplace does, so the numbers above mean the same at both. How an editor then offers the two channels is up to the editor. That has not been tried in each fork.

Both websites show the version with the highest number on the extension's page, so after a pre-release that is the pre-release. Open VSX adds *(pre-release version)* next to the number. The Marketplace gives the number alone.

### Branches and tags

All work happens on `main`, and every version with a new minor number is made from it. A fix for the release is made from a branch of its own, because `main` has moved on by then.

| Version | Made from | Number | Steps |
| --- | --- | --- | --- |
| Pre-release | `main` | An odd minor: `0.3.0`, then `0.3.1`, `0.3.2` | [Publish a pre-release](#publish-a-pre-release) |
| Release | `main` | The next even minor: `0.4.0` | [Publish a release](#publish-a-release) |
| Fix for the release | A release branch: `release/0.2` for `0.2.x` | The next patch: `0.2.1` | [Publish a fix for the release](#publish-a-fix-for-the-release) |

```text
main          o [v0.2.0] --- o [v0.3.0] --- fix --- o [v0.3.1] --- o [v0.4.0] --- o [v0.5.0]
               \
release/0.2     fix' --- o [v0.2.1]
```

`fix` is a fix made on `main`, and `fix'` is its copy on the release branch. Each `o` is the commit that `npm version` makes for a version. The work between the versions is left out.

- **`main` is ahead of the release.** It holds what has gone out only as a pre-release, and what has not gone out at all. The README that GitHub shows on the front page of the repository is the one on `main`, so it can describe things that people on the release do not have yet.
- **A release branch is named after the release it fixes** and starts at the tag of that release: `release/0.2` starts at `v0.2.0`. Make it when the first fix is needed. Only the newest release gets fixes: once `0.4.0` is out, VS Code moves everyone to it, and `release/0.2` can be deleted.
- **A fix goes to `main` first and is copied to the release branch,** never the other way round. `main` then has every fix, and a release branch is never merged into `main`.
- **A tag is the lasting record of a version.** `v0.2.1` names the exact commit that was published, and the publish workflow builds from that commit. Git keeps a commit for as long as a tag or a branch leads to it, so deleting a release branch loses nothing that was published. The tags of fixes are not part of the history of `main`, and do not need to be.
- **Never move a tag** once its version is published. A version that went wrong is followed by the next number.
- **Tag only on `main` and on a release branch.** Larger work can sit on a branch of its own and come into `main` through a pull request, merged in any of the three ways GitHub offers. A tag on such a branch would be left behind by **Squash and merge** and **Rebase and merge**, which copy the changes into new commits.
- **A branch runs its own copy of the workflows.** GitHub takes `ci.yml` and `publish.yml` from the commit that was pushed or tagged, not from `main`. A release branch therefore checks and publishes with the workflows its release was made with.
- **The README of a version links to the files of its tag,** not to `main`, so its links keep showing what that version shipped. The publish workflow and the two `vsix` scripts pass `--githubBranch` for this.

### The changelog

`CHANGELOG.md` follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). The tests fail when it does not.

- **While working,** add each change that a person using the extension would notice to `## [Unreleased]` at the top of the file. Put it under one of `### Added`, `### Changed`, `### Deprecated`, `### Removed`, `### Fixed` and `### Security`, and write it for that person, not as a commit message.
- **At a release or a pre-release,** turn `## [Unreleased]` into the heading of the version, with the date of the day it is tagged, and put a new, empty `## [Unreleased]` above it:

  ```markdown
  ## [Unreleased]

  ## [0.3.1] - 2026-12-20
  ```

  Then bring the links at the end of the file up to date. `[Unreleased]` compares the new tag with `HEAD`, and the new version gets a line that compares it with the version before it on the same branch:

  ```markdown
  [Unreleased]: https://github.com/cdwilson/open-in-dinkus/compare/v0.3.1...HEAD
  [0.3.1]: https://github.com/cdwilson/open-in-dinkus/compare/v0.3.0...v0.3.1
  ```

- **A pre-release** has `Pre-release.` as the first line under its heading. The top of the file explains that an odd minor number means a pre-release.
- **A fix for the release** gets its section on the release branch. Afterwards, copy the section and its link line into the file on `main`, so that the file there lists every version. Leave the `[Unreleased]` link on `main` as it is: it compares with the newest tag on `main`.
- **The newest version comes first,** going by date. A fix that goes out as `0.2.1` after pre-release `0.3.0` is listed above it.
- **A version that was withdrawn** stays in the file, with `[YANKED]` after its date.
- **The description of a GitHub release** is the section of its version. `node release-notes.mjs` prints it for the version in `package.json`, followed by the link that compares the version with the one before it. It joins the wrapped lines, because GitHub starts a new line at every line break in a description. When a section is corrected after its release, bring the release into line:

  ```sh
  node release-notes.mjs 0.3.0 | gh release edit v0.3.0 --notes-file -
  ```

### Publish a pre-release

A pre-release lets people try a change before everyone gets it. Everyone who has not asked for pre-releases stays on the latest release.

1. On `main`, turn `## [Unreleased]` in `CHANGELOG.md` into the section of the new version, with `Pre-release.` as the first line under the heading, as [The changelog](#the-changelog) describes, and commit.
2. Bump the version. This updates `package.json`, commits, and creates a matching `v…` tag.

   ```sh
   npm version patch   # 0.3.0 -> 0.3.1, for the next pre-release in a run
   npm version 0.5.0   # the first pre-release after release 0.4.0: the next odd minor number
   ```

3. Push the commit and the tag, and wait for the CI check on GitHub to pass:

   ```sh
   git push --follow-tags
   ```

4. Publish a GitHub release for the tag, marked as a pre-release, with the section of the version in `CHANGELOG.md` as its description. This starts the publish workflow, and the mark is what makes it publish a pre-release:

   ```sh
   node release-notes.mjs | gh release create v0.3.1 --prerelease --notes-file -
   ```

   On GitHub: **Releases > Draft a new release**, choose the tag, paste what `node release-notes.mjs` prints as the description, tick **Set as a pre-release**, **Publish release**.

5. Watch the run under the repository's **Actions** tab, or with `gh run watch`. The workflow refuses to publish if the release tag and the `package.json` version differ, or if the minor number is even, and it runs the tests first. Then it publishes to the Marketplace, and after that to Open VSX. If the run fails, see [When the publish workflow fails](#when-the-publish-workflow-fails).

6. When the Marketplace has verified the upload, check both channels:

   - [ ] In a VS Code that has the extension installed, its page in the Extensions view should still show the release version, with a **Switch to Pre-Release Version** button.
   - [ ] After choosing that button, the page should show the pre-release version, and what the pre-release adds should be there. To install it from a terminal instead: `code --install-extension cdwilson.open-in-dinkus --pre-release`.
   - [ ] <https://open-vsx.org/extension/cdwilson/open-in-dinkus> should show the pre-release version, with *(pre-release version)* next to its number.

**Nobody is told about a pre-release.** VS Code does not announce it. People on the release keep their version, and the only sign of the pre-release is the **Switch to Pre-Release Version** button on the extension's page. If you want people to try it, tell them yourself, for example in the GitHub issue that asked for the change, and say how to switch.

A version number can be published only once. If a pre-release goes wrong, fix the problem on `main` and publish the next one.

**Manual fallback.** Push the tag, run `npm run vsix:pre-release`, go to the publisher page, open the **…** menu next to the extension, choose **Update**, and upload the new `.vsix`. The pre-release mark is inside the file, so the upload is the same as for a release. Then check both channels as in step 6. [When the publish workflow fails](#when-the-publish-workflow-fails) says how to give the file to Open VSX.

### Publish a release

A release goes to everyone. It is made from `main`, so everything on `main` goes out with it, including what is still marked as experimental.

1. On `main`, turn `## [Unreleased]` in `CHANGELOG.md` into the section of the release, as [The changelog](#the-changelog) describes, and commit. If there were pre-releases since the last release, say as the first line under the heading that it brings the changes of the pre-releases below it to everyone: people on the release have not seen those sections. The section itself lists what changed since the last pre-release.
2. Bump to the next even minor number. Give the number yourself: `npm version minor` would give an odd one, and the number of a pre-release cannot be used again.

   ```sh
   npm version 0.4.0   # after release 0.2.x and pre-releases 0.3.x
   ```

3. Push the commit and the tag, and wait for the CI check on GitHub to pass:

   ```sh
   git push --follow-tags
   ```

4. Publish a GitHub release for the tag, with the section of the version in `CHANGELOG.md` as its description. This starts the publish workflow:

   ```sh
   node release-notes.mjs | gh release create v0.4.0 --notes-file -
   ```

   On GitHub: **Releases > Draft a new release**, choose the tag, paste what `node release-notes.mjs` prints as the description, **Publish release**.

5. Watch the run under the repository's **Actions** tab, or with `gh run watch`. The workflow refuses to publish if the release tag and the `package.json` version differ, or if the minor number is odd, and it runs the tests first. Then it publishes to the Marketplace, and after that to Open VSX. If the run fails, see [When the publish workflow fails](#when-the-publish-workflow-fails).

6. Delete the branch of the release before it, if there is one. VS Code updates everyone to the new release, the people on a pre-release too, because it is the higher number. So the older release gets no more fixes.

   ```sh
   git push origin --delete release/0.2
   git branch -D release/0.2
   ```

   `-D` is needed because the branch was never merged. Its tags keep its commits.

The next pre-release is then `0.5.0`.

A version number can be published only once. If a release goes wrong, [publish a fix](#publish-a-fix-for-the-release) as the next patch version.

**Manual fallback.** Push the tag, run `npm run vsix`, go to the publisher page, open the **…** menu next to the extension, choose **Update**, and upload the new `.vsix`. [When the publish workflow fails](#when-the-publish-workflow-fails) says how to give the file to Open VSX.

### Publish a fix for the release

When the release needs a fix, `main` usually holds changes that are not ready for everyone. So the fix goes out from a release branch, as the next patch number of the release. For a fix to `0.2.x`, read the note on `release/0.2` at the end of this section first.

1. Make the fix on `main`, like any change, with its line under `## [Unreleased]` in `CHANGELOG.md`, and push. If the code in question is no longer on `main`, leave this step out and make the fix on the release branch in step 3.
2. Switch to the release branch. The first fix for a release makes the branch, from the tag of the release:

   ```sh
   git switch -c release/0.4 v0.4.0   # the first fix for 0.4.x
   git switch release/0.4             # every fix after that
   ```

3. Copy the fix from `main`, giving the commit that `git log --oneline main` shows for it:

   ```sh
   git cherry-pick -x <commit>
   ```

   `-x` adds a line to the commit message that says which commit it was copied from. If `CHANGELOG.md` conflicts, settle it so that the file on the branch gains only the line for the fix, under `## [Unreleased]`.

4. Turn `## [Unreleased]` in `CHANGELOG.md` into the section of the new version, as [The changelog](#the-changelog) describes, and commit.
5. Bump the version:

   ```sh
   npm version patch   # 0.4.0 -> 0.4.1
   ```

6. Push the branch and the tag, and wait for the CI check on GitHub to pass:

   ```sh
   git push --follow-tags -u origin release/0.4
   ```

7. Publish a GitHub release for the tag, with the section of the version in `CHANGELOG.md` as its description. This starts the publish workflow:

   ```sh
   node release-notes.mjs | gh release create v0.4.1 --notes-file -
   ```

8. Watch the run under the repository's **Actions** tab, or with `gh run watch`. If the run fails, see [When the publish workflow fails](#when-the-publish-workflow-fails).
9. Back on `main`, copy the section of the fix and its link line into `CHANGELOG.md`, as [The changelog](#the-changelog) describes, commit and push.
10. If a pre-release with a higher number is out, [publish the next pre-release](#publish-a-pre-release). The people on it do not get the fix otherwise, because their `0.5.x` is the higher number.

**Manual fallback.** On the release branch, push the tag, run `npm run vsix`, and upload the file as for a release. [When the publish workflow fails](#when-the-publish-workflow-fails) says how to give the file to Open VSX.

**The first release branch, `release/0.2`,** starts at `v0.2.0`, which is older than pre-releases, the changelog format and this way of working. No fix has gone out from a release branch yet, so expect to adjust these steps the first time. On that branch:

- Make it with `git switch -c release/0.2 v0.2.0`, and bring the workflows and `release-notes.mjs` over from `main` as its first commit, with the `ovsx` tool that the publish workflow now runs:

  ```sh
  git checkout main -- .github/workflows release-notes.mjs
  npm install --save-dev ovsx
  git commit -am "Bring the workflows, release-notes.mjs and ovsx over from main"
  ```

  The workflows of `0.2.0` do not check pushes to a release branch, do not check that the version number suits the kind of release, and do not publish to Open VSX. `0.2.0` has no `release-notes.mjs`, and `ovsx` is not among its build tools.

- `CHANGELOG.md` there is in an older form, with no `## [Unreleased]` and no links. When the copy of a fix conflicts in that file, keep the file of the branch, and write the fix up as a `## 0.2.1` section above `## 0.2.0`, in the form the file has. `release-notes.mjs` reads that form too. The copy of the section on `main` takes the form of the file there.
- The manual fallback there is `npm run vsix` as it was in `0.2.0`, which is fine: the README of `0.2.0` links only to `SECURITY.md` and `LICENSE`.

### When the publish workflow fails

The workflow publishes to the Marketplace first and to Open VSX second, and stops at the first step that fails. So a run can end with the version at the Marketplace only. A version number can be published only once at each registry, which leaves two ways to finish:

- **Start the run again** when the cause was outside the repository: a registry that was down, or a trusted publisher that was not registered yet. Choose **Re-run failed jobs** on the page of the run, or use `gh run rerun <run-id> --failed`. A registry that already has the version is passed over, and the other one gets it. The run builds the tag again with the workflow as the tag has it, so this does not help when the workflow itself is at fault.
- **Publish by hand** otherwise. The manual fallback of each section above covers the Marketplace. Open VSX has no page for uploads, so it takes a token:
  1. Get the file. If the Marketplace has the version, download it from there, as in step 5 of [Set up Open VSX](#set-up-open-vsx-one-time), so that both registries hold the same file. Otherwise use the file you built for the manual fallback.
  2. Generate an access token and give it to the terminal, as in step 3 there. This time choose the namespace `cdwilson` and the extension `open-in-dinkus`, and tick **Publishing only**, so that the token can do nothing else.
  3. Publish the file, then delete the token and run `unset OVSX_PAT`:

     ```sh
     npx ovsx publish open-in-dinkus-0.3.1.vsix
     ```

## Maintenance

- **Dependency updates.** Dependabot opens a weekly pull request for the build tools and GitHub Actions. If CI passes, merge it. None of these tools ship inside the extension; it has no runtime dependencies, and a test fails if one is added.
- **TypeScript 7.** TypeScript stays on version 6 for now. `typescript-eslint`, which the linter is built on, does not accept version 7 yet, and `npm ci` refuses to install the two together. `.github/dependabot.yml` tells Dependabot to skip TypeScript's major versions for that reason. When `npm view typescript-eslint peerDependencies` shows a `typescript` range that includes 7, remove that entry and Dependabot will propose the update.
- **Minimum VS Code version.** `engines.vscode` in `package.json` is the oldest VS Code the extension supports. The `@types/vscode` version must be the same and never higher, so that code cannot use features missing from that version. Raise both together. Pre-releases need it to be 1.63 or later.
- **The Experimental badge.** `"tags": ["experimental"]` on a setting in `package.json` puts the **Experimental** badge next to its name in the Settings editor. `openInDinkus.openMethod`, `openInDinkus.openAtCursorLine`, `openInDinkus.openMode` and `openInDinkus.openInFolderWindow` have it. VS Code shows the badge from version 1.95; older versions show the setting without it. When the methods stop being experimental, remove the tags and the word `(experimental)` from `enumItemLabels` together. The tests check both.
- **Install scripts.** `allowScripts` in `package.json` stops two build tools from running scripts during `npm install`. Both work without them. If a future tool needs its install script, npm prints a notice; review it with `npm install-scripts ls` before approving.
- **`overrides` in `package.json`.** These force patched versions of two packages, `glob` and `minimatch`, used internally by the test and lint tools. When `npm audit` reports nothing without an entry, the entry can be removed.
- **The icons.** Both come from the Dinkus logo at <https://dinkus.textualize.io/assets/img/dinkus.webp>, which belongs to Textualize.
  - `images/icon.png` is the Marketplace icon: the logo scaled to 256 pixels. The Marketplace does not accept SVG icons.
  - `images/dinkus-light.svg` and `images/dinkus-dark.svg` are the title bar button: the logo's outline in one colour, the same silhouette the Dinkus website uses as a section separator. VS Code picks the file that matches the colour theme. The two files differ only in fill colour (`#424242` for light themes, `#C5C5C5` for dark), which are the greys VS Code uses for its own toolbar icons.
- **Where the menu entries appear.** Each entry under `menus` in `package.json` has a `group`, which names the section of the menu it sits in. VS Code shows the `navigation` section first and sorts the rest by name.
  - `navigation@100` (Explorer) puts the entry in VS Code's built-in first section. The number after `@` is its position within the section. VS Code's own entries there end with **Open in Integrated Terminal** at 30 and **Open in External Terminal** at 31, so 100 comes last. Another extension that uses a higher number will sit below it.
  - `Dinkus` (editor and editor tab) is a section of its own. It lands wherever that name sorts among the other sections, which is after VS Code's numbered sections such as `1_modification` and `9_cutcopypaste`.
- **If Dinkus changes its app identifier.** Update `DINKUS_BUNDLE_ID` in `src/dinkus.ts`. Find the current value with `mdls -name kMDItemCFBundleIdentifier /Applications/Dinkus.app`.
- **If Dinkus changes its command-line tool.** `DINKUS_CLI` in `src/dinkus.ts` is its path and `buildCliArgs` knows its options. The tool is a shell script, so reading `/Applications/Dinkus.app/Contents/Resources/bin/dinkus` shows what the current version accepts and what it runs. Check that everything it runs is still in `/usr/bin` or `/bin`, because that is the `PATH` it is given.
- **If Dinkus changes its URL scheme.** `buildOpenUrl` in `src/dinkus.ts` is the only place that knows it. The command-line tool builds the same URLs and is a quick way to see what the current version expects.
- **After a Dinkus update.** Run through the tables in [How Dinkus is asked to open things](#how-dinkus-is-asked-to-open-things) again. Then bring three places into line with what you found: *Ways of opening* in the README, the descriptions of `openInDinkus.openMethod` in `package.json`, and the list under [What to report to Textualize](#what-to-report-to-textualize).
