import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
	buildCliArgs,
	buildOpenUrl,
	buildPathArgs,
	buildUrlArgs,
	canPassLine,
	DINKUS_BUNDLE_ID,
	DINKUS_CLI,
	launchDinkus,
	OPEN_MODES,
	type OpenMode,
	type Runner,
} from '../dinkus';

// These tests never start Dinkus: they replace the function that runs `open`
// and the `dinkus` tool with a fake that records what it was asked to run.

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

	test('adds the line and the mode when asked for', () => {
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md', line: 12 }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md&line=12',
		);
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md' }, { mode: 'read' }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md&read=1',
		);
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md', line: 12 }, { mode: 'read' }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md&line=12&read=1',
		);
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md', line: 12 }, { mode: 'watch' }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md&line=12&watch=1',
		);
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md', line: 12 }, { mode: 'unchanged' }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md&line=12',
		);
	});

	test('a mode that is not one of the two adds nothing', () => {
		for (const mode of ['edit', 'read&tab', '', 'READ']) {
			assert.strictEqual(
				buildOpenUrl({ path: '/tmp/notes.md' }, { mode: mode as OpenMode }),
				'dinkus://open?path=%2Ftmp%2Fnotes.md',
				`sent something for ${JSON.stringify(mode)}`,
			);
		}
	});

	test('asks for a tab in the window of its folder for a file, and never for a folder', () => {
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md' }, { tab: true }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md&tab=1',
		);
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md', line: 12 }, { mode: 'watch', tab: true }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md&line=12&watch=1&tab=1',
		);
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes', folder: true }, { mode: 'read', tab: true }),
			'dinkus://open?path=%2Ftmp%2Fnotes&read=1',
		);
		assert.strictEqual(
			buildOpenUrl({ path: '/tmp/notes.md' }, { tab: false }),
			'dinkus://open?path=%2Ftmp%2Fnotes.md',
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

suite('buildPathArgs', () => {
	test('targets Dinkus by bundle identifier', () => {
		assert.deepStrictEqual(buildPathArgs([{ path: '/tmp/a.md' }]), ['-b', DINKUS_BUNDLE_ID, '/tmp/a.md']);
	});

	test('passes shell metacharacters through as plain text, one argument per file', () => {
		const tricky = '/tmp/$(touch pwned) `id` "quoted" & ; | \'single\'.md';
		assert.deepStrictEqual(buildPathArgs([{ path: tricky }, { path: '/tmp/b.md' }]), [
			'-b',
			DINKUS_BUNDLE_ID,
			tricky,
			'/tmp/b.md',
		]);
	});

	test('leaves the line out: a path cannot carry one', () => {
		assert.deepStrictEqual(buildPathArgs([{ path: '/tmp/a.md', line: 12 }]), ['-b', DINKUS_BUNDLE_ID, '/tmp/a.md']);
	});

	test('rejects paths that are not absolute', () => {
		for (const bad of ['notes.md', '--args', 'https://example.com/a.md', 'dinkus://open?path=/tmp/a.md']) {
			assert.throws(() => buildPathArgs([{ path: bad }]), `accepted ${bad}`);
		}
		assert.throws(() => buildPathArgs([{ path: '/tmp/a.md' }, { path: '-n' }]));
	});

	test('rejects an empty list', () => {
		assert.throws(() => buildPathArgs([]));
	});
});

suite('buildCliArgs', () => {
	test('puts the paths after --, so none can be read as an option', () => {
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/a.md' }, { path: '/-w' }]), ['--', '/tmp/a.md', '/-w']);
	});

	test('passes the line of a single file, and the mode', () => {
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/a.md', line: 12 }]), ['--line', '12', '--', '/tmp/a.md']);
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/a.md' }], { mode: 'read' }), ['--read', '--', '/tmp/a.md']);
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/a.md' }], { mode: 'watch' }), ['--watch', '--', '/tmp/a.md']);
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/a.md' }], { mode: 'unchanged' }), ['--', '/tmp/a.md']);
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/a.md', line: 12 }], { mode: 'read' }), [
			'--line',
			'12',
			'--read',
			'--',
			'/tmp/a.md',
		]);
	});

	test('a mode that is not one of the two adds no option', () => {
		for (const mode of ['edit', 'wait', '-w', '']) {
			assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/a.md' }], { mode: mode as OpenMode }), ['--', '/tmp/a.md']);
		}
	});

	test('asks for tabs in the folder\'s window when there is a file to open, and not for folders alone', () => {
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/a.md', line: 12 }], { mode: 'watch', tab: true }), [
			'--line',
			'12',
			'--watch',
			'--tab',
			'--',
			'/tmp/a.md',
		]);
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/notes', folder: true }, { path: '/tmp/a.md' }], { tab: true }), [
			'--tab',
			'--',
			'/tmp/notes',
			'/tmp/a.md',
		]);
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/notes', folder: true }], { tab: true }), ['--', '/tmp/notes']);
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/a.md' }], { tab: false }), ['--', '/tmp/a.md']);
	});

	test('passes no line when more than one thing is opened: the tool would give it to the first file', () => {
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/a.md' }, { path: '/tmp/b.md', line: 12 }]), [
			'--',
			'/tmp/a.md',
			'/tmp/b.md',
		]);
		assert.deepStrictEqual(buildCliArgs([{ path: '/tmp/a.md', line: 3 }, { path: '/tmp/folder' }]), [
			'--',
			'/tmp/a.md',
			'/tmp/folder',
		]);
	});

	test('rejects paths that are not absolute, a bad line and an empty list', () => {
		assert.throws(() => buildCliArgs([{ path: 'notes.md' }]));
		assert.throws(() => buildCliArgs([{ path: '--wait' }]));
		assert.throws(() => buildCliArgs([{ path: '/tmp/a.md', line: 0 }]));
		assert.throws(() => buildCliArgs([]));
	});
});

suite('buildUrlArgs', () => {
	test('targets Dinkus by bundle identifier, with one URL for each target', () => {
		assert.deepStrictEqual(buildUrlArgs([{ path: '/tmp/a.md', line: 7 }, { path: '/tmp/folder' }]), [
			'-b',
			DINKUS_BUNDLE_ID,
			'dinkus://open?path=%2Ftmp%2Fa.md&line=7',
			'dinkus://open?path=%2Ftmp%2Ffolder',
		]);
	});

	test('asks for the mode on every URL', () => {
		assert.deepStrictEqual(
			buildUrlArgs([{ path: '/tmp/a.md', line: 7 }, { path: '/tmp/b.md' }], { mode: 'read' }).slice(2),
			['dinkus://open?path=%2Ftmp%2Fa.md&line=7&read=1', 'dinkus://open?path=%2Ftmp%2Fb.md&read=1'],
		);
		assert.deepStrictEqual(
			buildUrlArgs([{ path: '/tmp/a.md' }, { path: '/tmp/notes', folder: true }], { mode: 'watch' }).slice(2),
			['dinkus://open?path=%2Ftmp%2Fa.md&watch=1', 'dinkus://open?path=%2Ftmp%2Fnotes&watch=1'],
		);
	});

	test('asks for a tab in the folder\'s window on the URL of every file, and of no folder', () => {
		assert.deepStrictEqual(
			buildUrlArgs([{ path: '/tmp/a.md', line: 7 }, { path: '/tmp/notes', folder: true }, { path: '/tmp/b.md' }], {
				tab: true,
			}).slice(2),
			[
				'dinkus://open?path=%2Ftmp%2Fa.md&line=7&tab=1',
				'dinkus://open?path=%2Ftmp%2Fnotes',
				'dinkus://open?path=%2Ftmp%2Fb.md&tab=1',
			],
		);
	});

	test('no argument after the bundle identifier can be read as an option', () => {
		const args = buildUrlArgs([{ path: '/-n' }, { path: '/--args/x.md' }]);

		for (const arg of args.slice(2)) {
			assert.ok(arg.startsWith('dinkus://open?path='), arg);
		}
	});

	test('rejects an empty list', () => {
		assert.throws(() => buildUrlArgs([]));
	});
});

suite('OPEN_MODES', () => {
	test('offers no mode, Read mode and Watch mode, and no way back to Edit mode', () => {
		assert.deepStrictEqual([...OPEN_MODES], ['unchanged', 'read', 'watch']);
	});
});

suite('canPassLine', () => {
	test('never with paths, always with URLs, and with the tool for one thing at a time', () => {
		assert.deepStrictEqual(
			[1, 2].map((count) => canPassLine('paths', count)),
			[false, false],
		);
		assert.deepStrictEqual(
			[1, 2].map((count) => canPassLine('cli', count)),
			[true, false],
		);
		assert.deepStrictEqual(
			[1, 2].map((count) => canPassLine('url', count)),
			[true, true],
		);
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

	const notes = () => path.join(folder, 'notes');
	const link = () => path.join(folder, 'link.md');

	suite('with paths', () => {
		test('runs /usr/bin/open once with the paths, and it is the method when none is named', async () => {
			const calls: Call[] = [];
			const targets = [{ path: fileA, line: 5 }, { path: fileB }, { path: notes() }];

			const results = [
				await launchDinkus(targets, { method: 'paths', mode: 'read', tab: true }, recorder(calls)),
				await launchDinkus(targets, {}, recorder(calls)),
			];

			assert.deepStrictEqual(results, [{ ok: true }, { ok: true }]);
			const expected = { file: '/usr/bin/open', args: ['-b', DINKUS_BUNDLE_ID, fileA, fileB, notes()] };
			assert.deepStrictEqual(calls, [expected, expected]);
		});

		test('passes the path as it was given, and leaves a missing file to open', async () => {
			const calls: Call[] = [];
			const missing = path.join(folder, 'missing.md');

			await launchDinkus([{ path: link() }, { path: missing }], { method: 'paths' }, recorder(calls));

			assert.deepStrictEqual(calls[0].args.slice(2), [link(), missing]);
		});
	});

	suite('with the command-line tool', () => {
		test('runs the tool inside the Dinkus app once, with the paths', async () => {
			const calls: Call[] = [];

			const result = await launchDinkus(
				[{ path: fileA, line: 5 }, { path: fileB }, { path: notes() }],
				{ method: 'cli' },
				recorder(calls),
			);

			assert.deepStrictEqual(result, { ok: true });
			assert.strictEqual(DINKUS_CLI, '/Applications/Dinkus.app/Contents/Resources/bin/dinkus');
			assert.deepStrictEqual(calls, [{ file: DINKUS_CLI, args: ['--', fileA, fileB, notes()] }]);
		});

		test('passes the line of a single file, and the mode', async () => {
			const calls: Call[] = [];

			await launchDinkus([{ path: fileA, line: 5 }], { method: 'cli', mode: 'read' }, recorder(calls));
			await launchDinkus([{ path: fileA, line: 5 }], { method: 'cli', mode: 'watch' }, recorder(calls));

			assert.deepStrictEqual(calls, [
				{ file: DINKUS_CLI, args: ['--line', '5', '--read', '--', fileA] },
				{ file: DINKUS_CLI, args: ['--line', '5', '--watch', '--', fileA] },
			]);
		});

		test('asks for tabs in the folder\'s window when a file is opened, and not for a folder alone', async () => {
			const calls: Call[] = [];

			await launchDinkus([{ path: fileA, line: 5 }], { method: 'cli', tab: true }, recorder(calls));
			await launchDinkus([{ path: notes() }, { path: fileB }], { method: 'cli', tab: true }, recorder(calls));
			await launchDinkus([{ path: notes() }], { method: 'cli', tab: true }, recorder(calls));

			assert.deepStrictEqual(
				calls.map((call) => call.args),
				[
					['--line', '5', '--tab', '--', fileA],
					['--tab', '--', notes(), fileB],
					['--', notes()],
				],
			);
		});

		test('sends the path with symbolic links resolved', async () => {
			const calls: Call[] = [];

			await launchDinkus([{ path: link(), line: 2 }], { method: 'cli' }, recorder(calls));

			assert.deepStrictEqual(calls[0].args, ['--line', '2', '--', fileA]);
		});

		test('runs nothing when a file does not exist: the tool would create it', async () => {
			const calls: Call[] = [];
			const missing = path.join(folder, 'missing.md');

			const result = await launchDinkus([{ path: missing }], { method: 'cli' }, recorder(calls));

			assert.deepStrictEqual(result, { ok: false, reason: 'failed', detail: `${missing} does not exist.` });
			assert.deepStrictEqual(calls, []);
		});

		test('says where it looked when the tool is not there', async () => {
			const run: Runner = async () => {
				throw Object.assign(new Error(`spawn ${DINKUS_CLI} ENOENT`), { code: 'ENOENT' });
			};

			const result = await launchDinkus([{ path: fileA }], { method: 'cli' }, run);

			assert.strictEqual(result.ok, false);
			assert.strictEqual(result.ok === false && result.reason, 'failed');
			assert.ok(result.ok === false && result.detail.includes(DINKUS_CLI), 'the path of the tool is missing');
			assert.ok(result.ok === false && result.detail.includes('1.18'), 'the version the method needs is missing');
		});

		test('reports what the tool printed when it fails', async () => {
			const run: Runner = async () => {
				throw Object.assign(new Error('dinkus: cannot resolve /tmp/a.md'), { code: 1 });
			};

			const result = await launchDinkus([{ path: fileA }], { method: 'cli' }, run);

			assert.deepStrictEqual(result, { ok: false, reason: 'failed', detail: 'dinkus: cannot resolve /tmp/a.md' });
		});
	});

	suite('with URLs', () => {
		test('runs /usr/bin/open once, with a URL for each file and folder', async () => {
			const calls: Call[] = [];

			const result = await launchDinkus(
				[{ path: fileA, line: 5 }, { path: fileB }, { path: notes() }],
				{ method: 'url' },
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
						buildOpenUrl({ path: notes() }),
					],
				},
			]);
		});

		test('asks for the mode when told to', async () => {
			const calls: Call[] = [];

			await launchDinkus([{ path: fileA, line: 5 }], { method: 'url', mode: 'read' }, recorder(calls));
			await launchDinkus([{ path: fileA, line: 5 }], { method: 'url', mode: 'watch' }, recorder(calls));

			assert.deepStrictEqual(calls[0].args.slice(2), [buildOpenUrl({ path: fileA, line: 5 }, { mode: 'read' })]);
			assert.ok(calls[0].args[2].endsWith('&line=5&read=1'));
			assert.ok(calls[1].args[2].endsWith('&line=5&watch=1'));
		});

		test('asks for a tab in the folder\'s window for each file, and finds the folders itself', async () => {
			const calls: Call[] = [];

			await launchDinkus(
				[{ path: fileA, line: 5 }, { path: notes() }, { path: link() }],
				{ method: 'url', tab: true },
				recorder(calls),
			);

			assert.deepStrictEqual(calls[0].args.slice(2), [
				`${buildOpenUrl({ path: fileA, line: 5 })}&tab=1`,
				buildOpenUrl({ path: notes() }),
				`${buildOpenUrl({ path: fileA })}&tab=1`,
			]);
		});

		test('sends the path with symbolic links resolved', async () => {
			const calls: Call[] = [];

			await launchDinkus([{ path: link(), line: 2 }], { method: 'url' }, recorder(calls));

			assert.deepStrictEqual(calls[0].args.slice(2), [buildOpenUrl({ path: fileA, line: 2 })]);
		});

		test('runs nothing when a file does not exist, and says which', async () => {
			const calls: Call[] = [];
			const missing = path.join(folder, 'missing.md');

			const result = await launchDinkus([{ path: fileA }, { path: missing }], { method: 'url' }, recorder(calls));

			assert.deepStrictEqual(result, { ok: false, reason: 'failed', detail: `${missing} does not exist.` });
			assert.deepStrictEqual(calls, []);
		});
	});

	for (const method of ['paths', 'cli', 'url'] as const) {
		suite(`with any method (${method})`, () => {
			test('reports when Dinkus is not installed', async () => {
				const run: Runner = async () => {
					throw new Error(
						'LSCopyApplicationURLsForBundleIdentifier() failed while trying to determine the application with bundle identifier io.textualize.dinkus.',
					);
				};

				const result = await launchDinkus([{ path: fileA }], { method }, run);

				assert.strictEqual(result.ok, false);
				assert.strictEqual(result.ok === false && result.reason, 'not-installed');
			});

			test('reports other failures with the error text', async () => {
				const run: Runner = async () => {
					throw new Error('The application cannot be opened.');
				};

				const result = await launchDinkus([{ path: fileA }], { method }, run);

				assert.deepStrictEqual(result, {
					ok: false,
					reason: 'failed',
					detail: 'The application cannot be opened.',
				});
			});

			test('runs nothing for a path that is not absolute or an empty list', async () => {
				const calls: Call[] = [];

				const results = [
					await launchDinkus([{ path: 'relative.md' }], { method }, recorder(calls)),
					await launchDinkus([], { method }, recorder(calls)),
				];

				assert.deepStrictEqual(
					results.map((result) => result.ok),
					[false, false],
				);
				assert.deepStrictEqual(calls, []);
			});
		});
	}
});
