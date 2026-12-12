import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { buildOpenArgs, buildOpenUrl, DINKUS_BUNDLE_ID, launchDinkus, type Runner } from '../dinkus';

// These tests never start Dinkus: they replace the function that runs `open`
// with a fake that records what it was asked to run.

interface Call {
	file: string;
	args: readonly string[];
}

const recorder =
	(calls: Call[]): Runner =>
	async (file, args) => {
		calls.push({ file, args });
	};

suite('buildOpenUrl', () => {
	test('names the file and nothing else by default', () => {
		assert.strictEqual(buildOpenUrl({ path: '/tmp/notes.md' }), 'dinkus://open?path=%2Ftmp%2Fnotes.md');
	});

	test('adds the line and Read mode when asked for', () => {
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md', line: 12 }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md&line=12',
		);
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md' }, { readMode: true }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md&read=1',
		);
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md', line: 12 }, { readMode: true }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md&line=12&read=1',
		);
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md', line: 12 }, { readMode: false }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md&line=12',
		);
	});

	test('encodes everything in the path but letters, digits and -._~', () => {
		const tricky = '/tmp/$(touch pwned) `id` "quoted" & ; | \'single\' (x)*!#?=+%é/a-b_c.d~e.md';

		const url = buildOpenUrl({ path: tricky, line: 3 });

		const prefix = 'dinkus://open?path=';
		const suffix = '&line=3';
		assert.ok(url.startsWith(prefix) && url.endsWith(suffix), url);
		const encoded = url.slice(prefix.length, -suffix.length);
		assert.match(encoded, /^[A-Za-z0-9\-._~%]+$/);
		assert.strictEqual(decodeURIComponent(encoded), tricky);
	});

	test('a name that looks like a parameter stays part of the path', () => {
		const url = buildOpenUrl({ path: '/tmp/a.md&read=1&line=9' });

		assert.deepStrictEqual([...new URL(url).searchParams.keys()], ['path']);
		assert.strictEqual(new URL(url).searchParams.get('path'), '/tmp/a.md&read=1&line=9');
	});

	test('rejects paths that are not absolute', () => {
		for (const bad of ['notes.md', '--args', 'https://example.com/a.md', '-n', '']) {
			assert.throws(() => buildOpenUrl({ path: bad }), `accepted ${JSON.stringify(bad)}`);
		}
	});

	test('rejects anything that is not a line number', () => {
		for (const line of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
			assert.throws(() => buildOpenUrl({ path: '/tmp/a.md', line }), `accepted ${line}`);
		}
	});
});

suite('buildOpenArgs', () => {
	test('targets Dinkus by bundle identifier, with one URL for each target', () => {
		assert.deepStrictEqual(buildOpenArgs([{ path: '/tmp/a.md', line: 7 }, { path: '/tmp/folder' }]), [
			'-b',
			DINKUS_BUNDLE_ID,
			'dinkus://open?path=%2Ftmp%2Fa.md&line=7',
			'dinkus://open?path=%2Ftmp%2Ffolder',
		]);
	});

	test('asks for Read mode on every URL', () => {
		assert.deepStrictEqual(
			buildOpenArgs([{ path: '/tmp/a.md', line: 7 }, { path: '/tmp/b.md' }], { readMode: true }).slice(2),
			['dinkus://open?path=%2Ftmp%2Fa.md&line=7&read=1', 'dinkus://open?path=%2Ftmp%2Fb.md&read=1'],
		);
	});

	test('no argument after the bundle identifier can be read as an option', () => {
		const args = buildOpenArgs([{ path: '/-n' }, { path: '/--args/x.md' }]);

		for (const arg of args.slice(2)) {
			assert.ok(arg.startsWith('dinkus://open?path='), arg);
		}
	});

	test('rejects an empty list', () => {
		assert.throws(() => buildOpenArgs([]));
	});
});

suite('launchDinkus', () => {
	let folder: string;
	let fileA: string;
	let fileB: string;

	suiteSetup(() => {
		// The real path: the temporary folder is itself behind a symbolic link on macOS.
		folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'open-in-dinkus-')));
		fileA = path.join(folder, 'a.md');
		fileB = path.join(folder, "b $(name) & 'quotes'.md");
		fs.writeFileSync(fileA, '# A\n');
		fs.writeFileSync(fileB, '# B\n');
		fs.mkdirSync(path.join(folder, 'notes'));
		fs.symlinkSync(fileA, path.join(folder, 'link.md'));
	});

	suiteTeardown(() => {
		fs.rmSync(folder, { recursive: true, force: true });
	});

	test('runs /usr/bin/open once, with a URL for each file and folder', async () => {
		const calls: Call[] = [];

		const result = await launchDinkus(
			[{ path: fileA, line: 5 }, { path: fileB }, { path: path.join(folder, 'notes') }],
			{},
			recorder(calls),
		);

		assert.deepStrictEqual(result, { ok: true });
		assert.deepStrictEqual(calls, [
			{
				file: '/usr/bin/open',
				args: [
					'-b',
					DINKUS_BUNDLE_ID,
					buildOpenUrl({ path: fileA, line: 5 }),
					buildOpenUrl({ path: fileB }),
					buildOpenUrl({ path: path.join(folder, 'notes') }),
				],
			},
		]);
	});

	test('asks for Read mode when told to', async () => {
		const calls: Call[] = [];

		await launchDinkus([{ path: fileA, line: 5 }], { readMode: true }, recorder(calls));

		assert.deepStrictEqual(calls[0].args.slice(2), [buildOpenUrl({ path: fileA, line: 5 }, { readMode: true })]);
		assert.ok(calls[0].args[2].endsWith('&line=5&read=1'));
	});

	test('sends the path with symbolic links resolved', async () => {
		const calls: Call[] = [];

		await launchDinkus([{ path: path.join(folder, 'link.md'), line: 2 }], {}, recorder(calls));

		assert.deepStrictEqual(calls[0].args.slice(2), [buildOpenUrl({ path: fileA, line: 2 })]);
	});

	test('reports when Dinkus is not installed', async () => {
		const run: Runner = async () => {
			throw new Error(
				'LSCopyApplicationURLsForBundleIdentifier() failed while trying to determine the application with bundle identifier io.textualize.dinkus.',
			);
		};

		const result = await launchDinkus([{ path: fileA }], {}, run);

		assert.strictEqual(result.ok, false);
		assert.strictEqual(result.ok === false && result.reason, 'not-installed');
	});

	test('reports other failures with the error text', async () => {
		const run: Runner = async () => {
			throw new Error('The application cannot be opened.');
		};

		const result = await launchDinkus([{ path: fileA }], {}, run);

		assert.deepStrictEqual(result, {
			ok: false,
			reason: 'failed',
			detail: 'The application cannot be opened.',
		});
	});

	test('runs nothing when a file does not exist, and says which', async () => {
		const calls: Call[] = [];
		const missing = path.join(folder, 'missing.md');

		const result = await launchDinkus([{ path: fileA }, { path: missing }], {}, recorder(calls));

		assert.deepStrictEqual(result, { ok: false, reason: 'failed', detail: `${missing} does not exist.` });
		assert.deepStrictEqual(calls, []);
	});

	test('runs nothing for a path that is not absolute, a bad line or an empty list', async () => {
		const calls: Call[] = [];

		const results = [
			await launchDinkus([{ path: 'relative.md' }], {}, recorder(calls)),
			await launchDinkus([{ path: fileA, line: 0 }], {}, recorder(calls)),
			await launchDinkus([], {}, recorder(calls)),
		];

		assert.deepStrictEqual(
			results.map((result) => result.ok),
			[false, false, false],
		);
		assert.deepStrictEqual(calls, []);
	});
});
