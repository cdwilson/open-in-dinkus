# Security policy

## Reporting a vulnerability

Please report security problems privately rather than in a public issue.

Go to the repository's [Security tab](https://github.com/cdwilson/open-in-dinkus/security) and choose **Report a vulnerability**. This opens a private report that only the maintainer can see.

Include what you found, the steps to reproduce it, and the versions of the extension, VS Code and macOS you used.

## Supported versions

Only the latest published version receives security fixes.

## How the extension limits risk

- It starts one program for each use of the command, by absolute path and without a shell. Each file or folder is one argument, so the extension never has a name interpreted as a command. Which program depends on the `openInDinkus.openMethod` setting:
  - **Open with paths** and **Open with URL** run `/usr/bin/open`. The app it opens is fixed in the code by its macOS bundle identifier. No setting can redirect it to a different program, and neither can another app that registers the `dinkus:` scheme.
  - **Open with CLI** runs the `dinkus` tool inside the Dinkus app, at `/Applications/Dinkus.app/Contents/Resources/bin/dinkus`. No setting can change that path. The tool is a shell script that is part of Dinkus, and it runs other tools itself: its safety is that of the Dinkus app it comes with. The paths are passed after `--`, so none can be read as one of its options, and it is not given a file that does not exist, which it would create.
- With **Open with URL**, each argument is a `dinkus:` URL with the path percent-encoded in it. The URL is made of text fixed in the code, letters, digits and `-._~%`, whatever the file is called, so a name cannot add a parameter to the URL or be read by `open` as an option.
- It only accepts absolute paths of files and folders on the local disk.
- Dinkus decides what it may read. With **Open with URL**, for a file or folder it has not opened before, it asks the user in an open panel, which the extension cannot see or answer.
- It passes a minimal set of environment variables to the program it starts, with `PATH` set to `/usr/bin:/bin`, so tokens and other values in VS Code's environment do not reach Dinkus or its tool. That includes `DINKUS_APP`, a variable the tool reads that would point it at another app.
- It has no runtime dependencies, makes no network requests, and collects no data.
