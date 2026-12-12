# Security policy

## Reporting a vulnerability

Please report security problems privately rather than in a public issue.

Go to the repository's [Security tab](https://github.com/cdwilson/open-in-dinkus/security) and choose **Report a vulnerability**. This opens a private report that only the maintainer can see.

Include what you found, the steps to reproduce it, and the versions of the extension, VS Code and macOS you used.

## Supported versions

Only the latest published version receives security fixes.

## How the extension limits risk

- It starts exactly one program, `/usr/bin/open`, by absolute path and without a shell, once for each use of the command. Each file or folder is one argument, so a name is never interpreted as a command.
- Each argument is a `dinkus:` URL with the path percent-encoded in it. The URL is made of text fixed in the code, letters, digits and `-._~%`, whatever the file is called, so a name cannot add a parameter to the URL or be read by `open` as an option.
- The app it opens is fixed in the code by its macOS bundle identifier. No setting can redirect it to a different program, and neither can another app that registers the `dinkus:` scheme.
- It only accepts absolute paths of files and folders on the local disk.
- Dinkus decides what it may read. For a file or folder it has not been allowed to read, it asks the user in an open panel, which the extension cannot see or answer.
- It passes a minimal set of environment variables to `open`, so tokens and other values in VS Code's environment do not reach the launched app.
- It has no runtime dependencies, makes no network requests, and collects no data.
