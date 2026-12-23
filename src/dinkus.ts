import { execFile } from 'node:child_process';
import { realpath, stat } from 'node:fs/promises';
import * as path from 'node:path';

/** Bundle identifier of the Dinkus app from the Mac App Store. */
export const DINKUS_BUNDLE_ID = 'io.textualize.dinkus';

/**
 * Absolute path to the macOS `open` tool. It is never looked up through PATH,
 * so a modified PATH cannot substitute a different program.
 */
const OPEN_BINARY = '/usr/bin/open';

/**
 * The `dinkus` command-line tool, a shell script that comes inside Dinkus 1.15
 * and later. The Mac App Store installs Dinkus in the Applications folder.
 * Dinkus > Advanced > Install Command Line Tool… only links this file into
 * /usr/local/bin, so it does not have to be installed to be run from here.
 */
export const DINKUS_CLI = '/Applications/Dinkus.app/Contents/Resources/bin/dinkus';

const LAUNCH_TIMEOUT_MS = 15_000;

/**
 * The ways of handing files and folders to Dinkus:
 * - `paths`: `open` with the paths, like a double-click in the Finder.
 * - `cli`: Dinkus's own command-line tool.
 * - `url`: `open` with a `dinkus:` URL for each of them.
 * What Dinkus does with each is in "How Dinkus is asked to open things" in
 * DEVELOPMENT.md.
 */
export type OpenMethod = 'paths' | 'cli' | 'url';

export const OPEN_METHODS: readonly OpenMethod[] = ['paths', 'cli', 'url'];

/**
 * The modes Dinkus can be asked to switch to, and `unchanged` for none. There
 * is no `edit`: nothing that can be sent switches a Dinkus window back to Edit
 * mode. Watch mode needs Dinkus 1.18.
 */
export type OpenMode = 'unchanged' | 'read' | 'watch';

export const OPEN_MODES: readonly OpenMode[] = ['unchanged', 'read', 'watch'];

/** Environment variables the programs are allowed to inherit from VS Code. */
const ENV_ALLOWLIST = ['HOME', 'USER', 'LOGNAME', 'TMPDIR', 'LANG', 'LC_ALL', '__CF_USER_TEXT_ENCODING'];

/** A file or folder to open in Dinkus. */
export interface DinkusTarget {
	/** Its absolute path on this Mac. */
	path: string;
	/** For a file: the line to put the caret on, counted from 1. */
	line?: number;
	/** Whether it is a folder. `launchDinkus` finds this out for the methods that need to know. */
	folder?: boolean;
}

export interface OpenOptions {
	/** How to hand the targets to Dinkus. `paths` when not given. */
	method?: OpenMethod;
	/** The mode to ask Dinkus to switch to. None when not given. Not possible with `paths`. */
	mode?: OpenMode;
	/**
	 * Ask Dinkus to open each file as a tab in the window of its folder, and not
	 * on its own. Folders open as they always do. Needs Dinkus 1.18. Not
	 * possible with `paths`.
	 */
	tab?: boolean;
}

export interface LaunchFailure {
	ok: false;
	reason: 'not-installed' | 'failed';
	detail: string;
}

export type LaunchResult = { ok: true } | LaunchFailure;

/**
 * Runs a program with an argument list and rejects with its error output on
 * failure. When the program could not be started, the error carries Node's
 * `code` for the reason, such as `ENOENT` for a program that is not there.
 */
export type Runner = (file: string, args: readonly string[]) => Promise<void>;

/**
 * Whether a method can put the caret on a line when this many files and
 * folders are opened at once. Paths cannot carry a line. The command-line
 * tool takes one line, for the first file it is given, so it is used only
 * when there is nothing else. Each URL carries its own.
 */
export function canPassLine(method: OpenMethod, targetCount: number): boolean {
	return method === 'url' || (method === 'cli' && targetCount === 1);
}

function requireAbsolute(filePath: string): void {
	if (!path.isAbsolute(filePath)) {
		throw new Error(`Not an absolute file path: ${filePath}`);
	}
}

function requireLineNumber(line: number): void {
	if (!Number.isSafeInteger(line) || line < 1) {
		throw new Error(`Not a line number: ${line}`);
	}
}

function requireTargets(targets: readonly DinkusTarget[]): void {
	if (targets.length === 0) {
		throw new Error('No files to open.');
	}
}

/**
 * The mode to ask for, which is also the name of the tool's option and of the
 * URL's parameter for it. Anything but the two modes means none.
 */
function requestedMode(options: OpenOptions): 'read' | 'watch' | undefined {
	return options.mode === 'read' || options.mode === 'watch' ? options.mode : undefined;
}

/**
 * The `paths` method: the argument list for `open`, with Dinkus by its bundle
 * identifier and then the paths. Every path must be absolute: `open` treats an
 * argument that looks like a URL as a URL and one that starts with "-" as an
 * option, and an absolute path can be neither.
 */
export function buildPathArgs(targets: readonly DinkusTarget[]): string[] {
	requireTargets(targets);
	for (const target of targets) {
		requireAbsolute(target.path);
	}
	return ['-b', DINKUS_BUNDLE_ID, ...targets.map((target) => target.path)];
}

/**
 * The `cli` method: the argument list for the `dinkus` tool. The paths come
 * after `--`, so none of them can be read as an option. The line is passed
 * only when a single file is opened: see `canPassLine`. The tool has one
 * `--tab` for everything it is given, and it is passed only when there is a
 * file to open as a tab.
 */
export function buildCliArgs(targets: readonly DinkusTarget[], options: OpenOptions = {}): string[] {
	requireTargets(targets);
	for (const target of targets) {
		requireAbsolute(target.path);
	}
	const args: string[] = [];
	const line = targets.length === 1 ? targets[0].line : undefined;
	if (line !== undefined) {
		requireLineNumber(line);
		args.push('--line', String(line));
	}
	const mode = requestedMode(options);
	if (mode) {
		args.push(`--${mode}`);
	}
	if (options.tab && targets.some((target) => !target.folder)) {
		args.push('--tab');
	}
	return [...args, '--', ...targets.map((target) => target.path)];
}

/**
 * Builds the `dinkus:` URL that opens a file or folder: a file at a line and
 * as a tab in the window of its folder, and either of them in a mode, when
 * those are asked for.
 *
 * Everything in the path except letters, digits and `-._~` is percent-encoded,
 * as Dinkus's own command-line tool does it. The URL is then the fixed text
 * here, those characters and `%`, whatever the file is called, so no name can
 * add a parameter of its own or be read by `open` as an option.
 */
export function buildOpenUrl(target: DinkusTarget, options: OpenOptions = {}): string {
	requireAbsolute(target.path);
	// encodeURIComponent leaves five more characters as they are.
	const encodedPath = encodeURIComponent(target.path).replace(
		/[!'()*]/g,
		(character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
	);
	let url = `dinkus://open?path=${encodedPath}`;
	if (target.line !== undefined) {
		requireLineNumber(target.line);
		url += `&line=${target.line}`;
	}
	const mode = requestedMode(options);
	if (mode) {
		url += `&${mode}=1`;
	}
	if (options.tab && !target.folder) {
		url += '&tab=1';
	}
	return url;
}

/**
 * The `url` method: the argument list for `open`, with Dinkus by its bundle
 * identifier and then one URL for each target. `-b` sends the URLs to Dinkus
 * whichever app has registered the `dinkus:` scheme.
 */
export function buildUrlArgs(targets: readonly DinkusTarget[], options: OpenOptions = {}): string[] {
	requireTargets(targets);
	return ['-b', DINKUS_BUNDLE_ID, ...targets.map((target) => buildOpenUrl(target, options))];
}

/** Only the variables the programs need, so nothing else in VS Code's environment reaches Dinkus. */
function minimalEnv(): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = { PATH: '/usr/bin:/bin' };
	for (const name of ENV_ALLOWLIST) {
		const value = process.env[name];
		if (value !== undefined) {
			env[name] = value;
		}
	}
	return env;
}

/**
 * The default runner. `execFile` starts the program directly, without a shell,
 * so its arguments are passed through exactly as they are and are never
 * interpreted as shell syntax.
 */
const runWithExecFile: Runner = (file, args) =>
	new Promise<void>((resolve, reject) => {
		execFile(
			file,
			[...args],
			{ env: minimalEnv(), timeout: LAUNCH_TIMEOUT_MS, shell: false },
			(error, _stdout, stderr) => {
				if (error) {
					reject(Object.assign(new Error(stderr.trim() || error.message), { code: error.code }));
				} else {
					resolve();
				}
			},
		);
	});

/**
 * The path with symbolic links resolved. Dinkus remembers which files it has
 * been allowed to read, and finds the ones it has open, by that path: a URL
 * with a path that goes through a link makes it ask for permission again.
 * This also makes sure the file is there, which matters for the command-line
 * tool: it creates a file it is given that does not exist.
 */
async function resolvePath(filePath: string): Promise<string> {
	requireAbsolute(filePath);
	try {
		return await realpath(filePath);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
			throw new Error(`${filePath} does not exist.`, { cause: error });
		}
		throw error;
	}
}

/**
 * The target with its path resolved, and with whether it is a folder: a file
 * can be asked for as a tab in the window of its folder, and a folder cannot.
 */
async function resolveTarget(target: DinkusTarget): Promise<DinkusTarget> {
	const resolved = await resolvePath(target.path);
	return { ...target, path: resolved, folder: (await stat(resolved)).isDirectory() };
}

/**
 * Asks Dinkus to open the given files and folders, all in one go, by the
 * method in `options`. Never throws.
 *
 * Success means the request was handed over. What Dinkus then does is out of
 * sight, and differs from method to method: see "How Dinkus is asked to open
 * things" in DEVELOPMENT.md.
 */
export async function launchDinkus(
	targets: readonly DinkusTarget[],
	options: OpenOptions = {},
	run: Runner = runWithExecFile,
): Promise<LaunchResult> {
	const method = options.method ?? 'paths';
	try {
		if (method === 'paths') {
			await run(OPEN_BINARY, buildPathArgs(targets));
			return { ok: true };
		}
		const resolved = await Promise.all(targets.map(resolveTarget));
		if (method === 'cli') {
			await run(DINKUS_CLI, buildCliArgs(resolved, options));
		} else {
			await run(OPEN_BINARY, buildUrlArgs(resolved, options));
		}
		return { ok: true };
	} catch (error) {
		if (method === 'cli' && (error as NodeJS.ErrnoException).code === 'ENOENT') {
			return {
				ok: false,
				reason: 'failed',
				detail: `The dinkus command-line tool was not found at ${DINKUS_CLI}. Open with CLI needs Dinkus 1.18 or later, installed in the Applications folder.`,
			};
		}
		const detail = error instanceof Error ? error.message : String(error);
		// What `open -b` prints when no installed app has the bundle identifier.
		const notInstalled = detail.includes('LSCopyApplicationURLsForBundleIdentifier');
		return { ok: false, reason: notInstalled ? 'not-installed' : 'failed', detail };
	}
}
