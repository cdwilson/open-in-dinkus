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
| `package.json` | The manifest. Declares the **Open in Dinkus** command, the menus it appears in (`contributes.menus`), the four settings, and the Marketplace listing details. |
| `src/extension.ts` | Entry point. Registers the command and handles the user-facing flow: messages, saving, error reporting. |
| `src/targets.ts` | Works out which files and folders a command invocation refers to, which of them Dinkus can open, and which line the cursor is on in each. |
| `src/dinkus.ts` | Asks Dinkus to open them by running `/usr/bin/open -b io.textualize.dinkus <URLs>` once, with one `dinkus:` URL for each file or folder. |
| `src/test/` | Automated tests. |
| `esbuild.js` | Build script. Bundles `src/` into one file, `dist/extension.js`, which is what VS Code loads and what gets published. |
| `examples/` | Markdown files for trying the extension. Not published. |
| `.vscode/` | Makes F5 work in this repository. Not published. |
| `.github/` | Automated checks, the release workflow, and dependency update settings. |

The `when` conditions in `contributes.menus` control where the command is visible: only on macOS (`isMac`), only for Markdown (`resourceLangId == markdown`), and only for files on the local disk (`resourceScheme == file`). The Explorer entry also accepts folders (`explorerResourceIsFolder`). It is one entry with one position for both, which is what keeps the menu the same whether a file or a folder is right-clicked.

### How Dinkus is asked to open things

Dinkus 1.15 added a URL scheme for other programs: `dinkus://open?path=<absolute path>&line=<number>&read=1`, where `line` and `read` are optional. The extension uses nothing else. One use of the command is one run of `open`:

```sh
/usr/bin/open -b io.textualize.dinkus 'dinkus://open?path=%2FUsers%2Fyou%2Fnotes.md&line=12&read=1'
```

- **One URL for each file or folder**, all in the same run. `buildOpenUrl` in `src/dinkus.ts` makes them.
- **`-b` names Dinkus** by its bundle identifier, so the URLs go to Dinkus whichever app has registered the `dinkus:` scheme.
- **`path`** is the path with symbolic links resolved, percent-encoded. Dinkus remembers and finds files by that path: a path that goes through a link made it ask for permission again for a file it already had.
- **`line`** puts the caret on that line, counted from 1. It is sent for a file that is showing in an editor, when `openInDinkus.openAtCursorLine` is on.
- **`read=1`** switches Dinkus to Read mode. It is sent with every URL when `openInDinkus.openInReadMode` is on. On a folder's URL it did nothing.

**Why a URL and not the path.** Handing Dinkus the path itself (`open -b io.textualize.dinkus notes.md`, which is what versions up to 0.2.0 did) cannot carry a line or a mode. Dinkus's own `dinkus` command-line tool sends the path and then, half a second later, a URL for the line. That second request was dropped when Dinkus was still starting, and it opened the file a second time while a folder window was open. One URL has neither problem. Its price is the permission panel described next: being handed a path by `open` is what lets a sandboxed app read a file, and a URL does not do that.

Everything below was tried against Dinkus 1.16.0 (27) on macOS 27.2.1. Run through it again when Dinkus changes.

**The permission panel.** For a file Dinkus has not been allowed to read, it shows an open panel that says "Dinkus needs your permission to open …", with the file selected, and opens the file when the user chooses **Open**. Files under `/private/tmp` are asked about like any other.

| What was tried | What Dinkus did |
| --- | --- |
| A file it was allowed earlier, also in an earlier run of Dinkus | Opened it with no panel, in 21 of 21 starts of Dinkus. |
| The same file after it was replaced by a new one of the same name | Opened it with no panel. |
| **Cancel** in the panel | Opened nothing and showed nothing. |
| Three files it had not been allowed, in one run of `open` | Asked about the first, opened it, and dropped the other two. |
| Files it had been allowed and a folder it had not, in one run of `open`, in either order | Opened the files, asked about the folder, and opened it. |
| A second file or folder it had not been allowed, in a second run of `open`, while the panel for the first was up | Dropped it in 3 runs. In a fourth run it showed a second panel, behind another window. A file it had been allowed opened at once, behind the panel. |
| A folder it had not been allowed | Asked in the same way, then opened a folder window. |
| A folder it was allowed in an earlier run | Opened it with no panel in 5 of 6 runs of Dinkus, and asked again in 1. |
| A file inside a folder that is open in Dinkus | Opened it with no panel, also when the file had never been opened. |
| A file inside a folder allowed in an earlier run, with the folder not open | Asked. |
| A path that does not exist | Showed an alert: "… could not be found." The extension checks first and reports it itself. |

The extension cannot see any of this. `open` succeeds as soon as macOS has passed the URLs on, so the command reports success whether Dinkus opens the file, asks about it, or drops it.

**Where the file opens, and the line.**

| State of Dinkus | What a URL for a file did |
| --- | --- |
| Not running | Dinkus started with the file in a tab and the caret on the line, in 10 of 10 starts. One of them was a file of 20,000 lines, which took 22 seconds to appear. |
| Not running, two files in one run of `open` | Both opened as tabs of one window, each at its line. |
| Not running, a second file sent 0.3 to 0.9 seconds after the first | Both opened as tabs of one window, in 8 of 8 starts. |
| Running, with a window of documents | Opened the file as a new tab, or switched to the tab it was already in, and moved the caret to the line. Asked for twice within 0.2 seconds, the file opened once. |
| Running, with a folder window in front of a window of documents | The same, in the window of documents, which stayed behind the folder window. 3 of 3. |
| Started on a folder, so its first window is a folder window | Opened the file in a new window. A second request, for that file again, opened it once more in another new window. That happened in 2 of 4 repeat requests. |

With more Dinkus windows open than in these rows, where a file landed varied from run to run.

**Read mode.**

- A line worked in Read mode when Dinkus had to be started, with `read=1`, and when the file opened as a new tab.
- Nothing sent by URL switches back to Edit mode: not a URL without `read`, and not `read=0`. Only the **Edit | Read** switch in Dinkus does, or starting Dinkus again.
- The mode belongs to the window, not to the one document: its other tabs showed in Read mode too. A second Dinkus window stayed in Edit mode.
- In Read mode, a URL for a file that was open in a tab that was not in front switched to the tab and did not go to the line, in 3 of 3 tries. With the tab in front, the line worked, 3 of 3. In Edit mode the line worked in both cases.

If a later Dinkus asks about every file of a request, or opens a file inside a folder it has been allowed without asking, the notes about those in the README can go. If it gains a way to pass a file's access with a URL, the panel goes altogether.

### Pictures and the root folder

Dinkus opens things in one of two ways: a *folder* (File > Open Folder…), or a document *on its own*. Only a folder gives Dinkus a root, which it needs to resolve picture paths that start with a slash, such as `/assets/a.png`.

A URL for a file opens the document on its own. Tested against Dinkus 1.16.0:

| What is sent | What Dinkus does |
| --- | --- |
| A URL for the file (what the extension does) | Opens the document on its own, after the permission panel if it has not been allowed the file. It then asks for access to the folder that holds the file's relative pictures. Slash-rooted pictures are not shown, and Dinkus does not ask about them. |
| A URL for the folder, then a URL for a file inside it | Opens a folder window, and the document on its own in another window. Relative pictures show without a question, slash-rooted ones still do not. |
| A URL for the same folder twice | Two folder windows. |

So sending the workspace folder as well does not give the document a root, and it leaves an extra window behind each time. That is why the extension sends only the file.

A folder is sent only when the user asks for one, by right-clicking it in the Explorer. Dinkus then opens a folder window with that folder as its root. The URL has no parameter that could carry a root for a file.

Supporting slash-rooted pictures needs a change in Dinkus, for example opening a file from another app as a tab in the window of an already-open folder that contains it, or a parameter on the URL that names the root. If that arrives, the place to use it is `buildOpenUrl` in `src/dinkus.ts`, with `vscode.workspace.getWorkspaceFolder(uri)` supplying the root. `examples/image-paths/images.md` is the test case.

## One-time setup

1. Install [Node.js](https://nodejs.org/) 22 or later.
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
3. In that window, check each of these opens the file in Dinkus. The first time Dinkus is asked for a file or a folder, it shows a panel that says "Dinkus needs your permission to open …": choose **Open**. Do the steps in this order, so that each file has been allowed before a step opens it together with others.

   - [ ] Explorer: right-click `sample.md` > **Open in Dinkus**.
   - [ ] Explorer: right-click the file named `tricky $(name) & 'quotes'.md` > **Open in Dinkus**. It should open normally despite its name.
   - [ ] Explorer: select both files (Cmd-click), right-click one > **Open in Dinkus**. Both should open.
   - [ ] Explorer: right-click the `image-paths` folder > **Open in Dinkus**. Dinkus should open a folder window with `image-paths` as its root. Close that window in Dinkus before going on: while a folder window is open, files can open behind it or twice.
   - [ ] Explorer: select `sample.md`, the `assets` folder and `assets/a.png` (Cmd-click), right-click `sample.md` > **Open in Dinkus**. The file and the folder should open, and the picture should not. Close the folder window again.
   - [ ] Explorer: in the menus for `sample.md` and for the `assets` folder, **Open in Dinkus** should be the last entry of the first section, directly below **Open in Integrated Terminal**.
   - [ ] Open `sample.md`, right-click inside the editor > **Open in Dinkus**.
   - [ ] Click the Dinkus button (three asterisks) at the top right of the editor. Check it is visible in both a light and a dark theme.
   - [ ] Right-click the editor's tab > **Open in Dinkus**.
   - [ ] Press Cmd+Shift+P and run **Open in Dinkus**.
   - [ ] Type something in `sample.md` without saving, then open it in Dinkus. The file should be saved and Dinkus should show the new text.
   - [ ] Open `image-paths/images.md` in Dinkus. Dinkus should ask for access to the `examples` folder; after **Allow…**, pictures B and C should appear. Picture A, whose path starts with a slash, is expected to stay missing: see [Pictures and the root folder](#pictures-and-the-root-folder).
   - [ ] Open `lines.md`, put the cursor on line 101 and open it in Dinkus. The caret should be on "This is line 101." Put the cursor on line 31 and open it again: the caret should move there, in the same tab.
   - [ ] Quit Dinkus, put the cursor on line 61 and open `lines.md` in Dinkus once more. Dinkus should start with the file in one tab and the caret on "This is line 61."
   - [ ] In Settings, turn off **Open in Dinkus: Open At Cursor Line**. Put the cursor on line 91 and open `lines.md` in Dinkus. The caret should stay where it was. Turn the setting on again.
   - [ ] In Settings, turn on **Open in Dinkus: Open In Read Mode**. Put the cursor on line 21 and open `lines.md` in Dinkus. **Read** should be selected in Dinkus's title bar, with "This is line 21." in view. Turn the setting off again, and choose **Edit** in Dinkus: the setting does not switch it back.

4. Check the things that should *not* happen:

   - [ ] Create a non-Markdown file (for example `notes.txt`). It should have no **Open in Dinkus** entry and no title bar button.
   - [ ] Press Cmd+N for a new untitled file and set its language to Markdown. The menu entries should not appear, because the file is not on disk yet.
   - [ ] In Settings, turn off **Open in Dinkus: Show Editor Title Button**. The button should disappear and the menu entries remain.

5. After changing code, press Cmd+R in the Extension Development Host window to reload it with the new build. Breakpoints set in `src/` in the first window work. To see the extension's log, run **Output: Show Output Channels…** in the development host and pick **Open in Dinkus**.

### 2. Run the automated tests

```sh
npm test
```

This type-checks and lints the code, builds it, downloads a private copy of VS Code into `.vscode-test/` (first run only, about 370 MB), and runs the tests inside it. A VS Code window flashes open and closes. Dinkus is not started.

To also run the four tests that really start Dinkus:

```sh
npm run test:dinkus
```

In order, they open three example files at once (`sample.md`, the file with the tricky name, and `image-paths/images.md`), `lines.md` with the cursor on line 101, `lines.md` again in Read mode with the cursor on line 61, and the `examples` folder.

Do the F5 checklist first, and quit Dinkus. The checklist gets Dinkus's permission for each of those files, and the tests cannot answer its panel: a file Dinkus has not been allowed stops at the panel, and the requests that follow it can be lost. If a panel appears, choose **Open** and run the tests again.

Each test passes when macOS has handed its request to Dinkus. It cannot see inside Dinkus, so look yourself. Expect one window with the four files as tabs, `lines.md` in front in Read mode with "This is line 61." in view, and a folder window for `examples` in front of it. Dinkus may ask about the folder. Check the pictures in the `images.md` tab against the F5 checklist above, and choose **Edit** in Dinkus's title bar afterwards.

### 3. Install the packaged extension

This tests the exact file you would publish.

```sh
npm run vsix
code --install-extension open-in-dinkus-0.1.0.vsix
```

`npm run vsix` creates `open-in-dinkus-<version>.vsix` and lists the files inside it. Check that list: it should contain only `package.json`, `readme.md`, `changelog.md`, `LICENSE.txt`, `dist/extension.js`, and three files in `images/`: `icon.png`, `dinkus-light.svg` and `dinkus-dark.svg`.

Then reload VS Code (**Developer: Reload Window**) and use the extension for real work for a while. If you still have the Typora Open extension installed, both will show their own menu entries; disable it if you want to compare cleanly.

To remove the test install:

```sh
code --uninstall-extension cdwilson.open-in-dinkus
```

If the `code` command is not found, run **Shell Command: Install 'code' command in PATH** from the Command Palette, or install the file from the Extensions view: **…** menu > **Install from VSIX…**.

## Publishing

Extensions are published to the [Visual Studio Marketplace](https://marketplace.visualstudio.com/vscode) under a *publisher*. This extension's publisher ID is `cdwilson` (the `publisher` field in `package.json`), so its full ID is `cdwilson.open-in-dinkus`.

A publisher also has a display name, which is what the Marketplace and the Extensions view of VS Code show next to the extension. For this extension it is **Chris Wilson**. The display name is set on the publisher's Marketplace profile, not in `package.json`, so an extension installed from a local `.vsix` shows `cdwilson` instead.

> **About older tutorials.** Many guides tell you to create an Azure DevOps Personal Access Token and run `vsce login` and `vsce publish`. Microsoft retires those tokens on **December 1, 2026**, so this guide does not use them. The two methods below need no token: uploading through the website, and publishing from GitHub Actions with Trusted Publishing.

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

`.github/workflows/publish.yml` publishes to the Marketplace whenever you publish a GitHub release. It signs in with *Trusted Publishing*: GitHub proves to the Marketplace which repository and workflow is running, so no secret is stored anywhere. You tell the Marketplace once which workflow to trust:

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

Do not rename `publish.yml` afterwards; the policy identifies the workflow by that file name.

This workflow has not been run yet, because it needs the publisher and policy above. Treat the first automated release as a test: watch the run, and if it fails, the manual upload below still works. Microsoft's documentation does not say whether a brand-new extension can be created through Trusted Publishing, which is another reason to do the first release by hand.

### Every later release

1. Describe the changes in `CHANGELOG.md` under a new version heading and commit.
2. Bump the version. This updates `package.json`, commits, and creates a matching `v…` tag:

   ```sh
   npm version patch   # 0.1.0 -> 0.1.1, for fixes
   npm version minor   # 0.1.0 -> 0.2.0, for new features
   ```

3. Push the commit and the tag, and wait for the CI check on GitHub to pass:

   ```sh
   git push --follow-tags
   ```

4. Publish a GitHub release for that tag. This starts the publish workflow:

   ```sh
   gh release create v0.1.1 --generate-notes
   ```

   You can also do this on GitHub: **Releases > Draft a new release**, choose the tag, **Publish release**.

5. Watch the run under the repository's **Actions** tab, or with `gh run watch`. The workflow refuses to publish if the release tag and the `package.json` version differ, and it runs the tests first.

A version number can be published only once. If a release goes wrong, fix the problem and release the next patch version.

**Manual fallback.** Run `npm run vsix`, go to the publisher page, open the **…** menu next to the extension, choose **Update**, and upload the new `.vsix`.

### Optional: publish to Open VSX

VS Code forks such as Cursor, Windsurf and VSCodium cannot use Microsoft's Marketplace; they install from [Open VSX](https://open-vsx.org/). To list the extension there as well:

1. Create an [Eclipse account](https://accounts.eclipse.org/user/register), entering your GitHub username in the form.
2. Sign in at <https://open-vsx.org> with GitHub. Under **Settings > Profile**, select **Log in with Eclipse**, then read and accept the Publisher Agreement.
3. Under **Settings > Access Tokens**, generate a token and copy it. It is shown only once. Treat it like a password and do not commit it.
4. Create the namespace once, then publish the same `.vsix` you uploaded to the Marketplace:

   ```sh
   npx ovsx create-namespace cdwilson -p <token>
   npx ovsx publish open-in-dinkus-0.1.0.vsix -p <token>
   ```

## Maintenance

- **Dependency updates.** Dependabot opens a weekly pull request for the build tools and GitHub Actions. If CI passes, merge it. None of these tools ship inside the extension; it has no runtime dependencies, and a test fails if one is added.
- **TypeScript 7.** TypeScript stays on version 6 for now. `typescript-eslint`, which the linter is built on, does not accept version 7 yet, and `npm ci` refuses to install the two together. `.github/dependabot.yml` tells Dependabot to skip TypeScript's major versions for that reason. When `npm view typescript-eslint peerDependencies` shows a `typescript` range that includes 7, remove that entry and Dependabot will propose the update.
- **Minimum VS Code version.** `engines.vscode` in `package.json` is the oldest VS Code the extension supports. The `@types/vscode` version must be the same and never higher, so that code cannot use features missing from that version. Raise both together.
- **Install scripts.** `allowScripts` in `package.json` stops two build tools from running scripts during `npm install`. Both work without them. If a future tool needs its install script, npm prints a notice; review it with `npm install-scripts ls` before approving.
- **`overrides` in `package.json`.** These force patched versions of four packages used internally by the test and lint tools. When `npm audit` reports nothing without an entry, the entry can be removed.
- **The icons.** Both come from the Dinkus logo at <https://dinkus.textualize.io/assets/img/dinkus.webp>, which belongs to Textualize.
  - `images/icon.png` is the Marketplace icon: the logo scaled to 256 pixels. The Marketplace does not accept SVG icons.
  - `images/dinkus-light.svg` and `images/dinkus-dark.svg` are the title bar button: the logo's outline in one colour, the same silhouette the Dinkus website uses as a section separator. VS Code picks the file that matches the colour theme. The two files differ only in fill colour (`#424242` for light themes, `#C5C5C5` for dark), which are the greys VS Code uses for its own toolbar icons.
- **Where the menu entries appear.** Each entry under `menus` in `package.json` has a `group`, which names the section of the menu it sits in. VS Code shows the `navigation` section first and sorts the rest by name.
  - `navigation@100` (Explorer) puts the entry in VS Code's built-in first section. The number after `@` is its position within the section. VS Code's own entries there end with **Open in Integrated Terminal** at 30 and **Open in External Terminal** at 31, so 100 comes last. Another extension that uses a higher number will sit below it.
  - `Dinkus` (editor and editor tab) is a section of its own. It lands wherever that name sorts among the other sections, which is after VS Code's numbered sections such as `1_modification` and `9_cutcopypaste`.
- **If Dinkus changes its app identifier.** Update `DINKUS_BUNDLE_ID` in `src/dinkus.ts`. Find the current value with `mdls -name kMDItemCFBundleIdentifier /Applications/Dinkus.app`.
- **If Dinkus changes its URL scheme.** `buildOpenUrl` in `src/dinkus.ts` is the only place that knows it. Dinkus's own command-line tool, `Dinkus.app/Contents/Resources/bin/dinkus`, is a shell script that builds the same URLs and is a quick way to see what the current version expects. After a Dinkus update, run through the tables in [How Dinkus is asked to open things](#how-dinkus-is-asked-to-open-things) again.
