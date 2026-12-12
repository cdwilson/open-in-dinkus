import { execFile } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import * as path from 'node:path';

/** Bundle identifier of the Dinkus app from the Mac App Store. */
export const DINKUS_BUNDLE_ID = 'io.textualize.dinkus';

/**
 * Absolute path to the macOS `open` tool. It is never looked up through PATH,
 * so a modified PATH cannot substitute a different program.
 */
const OPEN_BINARY = '/usr/bin/open';

const LAUNCH_TIMEOUT_MS = 15_000;

/** Environment variables `open` is allowed to inherit from VS Code. */
const ENV_ALLOWLIST = ['HOME', 'USER', 'LOGNAME', 'TMPDIR', 'LANG', 'LC_ALL', '__CF_USER_TEXT_ENCODING'];

/** A file or folder to open in Dinkus. */
export interface DinkusTarget {
	/** Its absolute path on this Mac. */
	path: string;
	/** For a file: the line to put the caret on, counted from 1. */
	line?: number;
}

export interface OpenOptions {
	/** Ask Dinkus to switch to Read mode. */
	readMode?: boolean;
}

export interface LaunchFailure {
	ok: false;
	reason: 'not-installed' | 'failed';
	detail: string;
}

export type LaunchResult = { ok: true } | LaunchFailure;

/** Runs a program with an argument list and rejects with its error output on failure. */
export type Runner = (file: string, args: readonly string[]) => Promise<void>;

/**
 * Builds the `dinkus:` URL that opens a file or folder: a file at a line and
 * in Read mode when those are asked for.
 *
 * Everything in the path except letters, digits and `-._~` is percent-encoded,
 * as Dinkus's own command-line tool does it. The URL is then the fixed text
 * here, those characters and `%`, whatever the file is called, so no name can
 * add a parameter of its own or be read by `open` as an option.
 */
export function buildOpenUrl(target: DinkusTarget, options: OpenOptions = {}): string {
	if (!path.isAbsolute(target.path)) {
		throw new Error(`Not an absolute file path: ${target.path}`);
	}
	// encodeURIComponent leaves five more characters as they are.
	const encodedPath = encodeURIComponent(target.path).replace(
		/[!'()*]/g,
		(character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
	);
	let url = `dinkus://open?path=${encodedPath}`;
	if (target.line !== undefined) {
		if (!Number.isSafeInteger(target.line) || target.line < 1) {
			throw new Error(`Not a line number: ${target.line}`);
		}
		url += `&line=${target.line}`;
	}
	if (options.readMode) {
		url += '&read=1';
	}
	return url;
}

/**
 * Builds the argument list for `open`: Dinkus by its bundle identifier, then
 * one URL for each target. `-b` sends the URLs to Dinkus whichever app has
 * registered the `dinkus:` scheme.
 */
export function buildOpenArgs(targets: readonly DinkusTarget[], options: OpenOptions = {}): string[] {
	if (targets.length === 0) {
		throw new Error('No files to open.');
	}
	return ['-b', DINKUS_BUNDLE_ID, ...targets.map((target) => buildOpenUrl(target, options))];
}

/** Only the variables `open` needs, so nothing else in VS Code's environment reaches Dinkus. */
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
					reject(new Error(stderr.trim() || error.message));
				} else {
					resolve();
				}
			},
		);
	});

/**
 * The path with symbolic links resolved. Dinkus remembers which files it has
 * been allowed to read, and finds the ones it has open, by that path: a path
 * that goes through a link makes it ask for permission again.
 */
async function resolvePath(filePath: string): Promise<string> {
	if (!path.isAbsolute(filePath)) {
		throw new Error(`Not an absolute file path: ${filePath}`);
	}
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
 * Asks Dinkus to open the given files and folders, all in one run of `open`.
 * Never throws.
 *
 * Success means macOS has handed Dinkus the URLs. What Dinkus then does is out
 * of sight: for a file or folder it has not been allowed to read, it asks the
 * user in an open panel first. See "How Dinkus is asked to open things" in
 * DEVELOPMENT.md.
 */
export async function launchDinkus(
	targets: readonly DinkusTarget[],
	options: OpenOptions = {},
	run: Runner = runWithExecFile,
): Promise<LaunchResult> {
	try {
		const resolved = await Promise.all(
			targets.map(async (target) => ({ ...target, path: await resolvePath(target.path) })),
		);
		await run(OPEN_BINARY, buildOpenArgs(resolved, options));
		return { ok: true };
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		// What `open -b` prints when no installed app has the bundle identifier.
		const notInstalled = detail.includes('LSCopyApplicationURLsForBundleIdentifier');
		return { ok: false, reason: notInstalled ? 'not-installed' : 'failed', detail };
	}
}
