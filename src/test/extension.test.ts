import * as assert from 'node:assert';
import * as vscode from 'vscode';
import { OPEN_METHODS } from '../dinkus';

const EXTENSION_ID = 'cdwilson.open-in-dinkus';
const COMMAND_ID = 'openInDinkus.open';

interface MenuItem {
	command: string;
	when?: string;
	group?: string;
}

/** Shows `lines.md` from the examples folder in the active editor, with the cursor on a line counted from 1. */
async function showLinesFileAtLine(line: number): Promise<void> {
	const folder = vscode.workspace.workspaceFolders?.[0];
	assert.ok(folder, 'the examples folder should be open in the test instance');
	const editor = await vscode.window.showTextDocument(vscode.Uri.joinPath(folder.uri, 'lines.md'));
	const position = new vscode.Position(line - 1, 0);
	editor.selection = new vscode.Selection(position, position);
}

/** Runs `action` with the given openInDinkus settings, and puts the settings back afterwards. */
async function withSettings<T>(values: Record<string, unknown>, action: () => Thenable<T>): Promise<T> {
	const settings = vscode.workspace.getConfiguration('openInDinkus');
	for (const [name, value] of Object.entries(values)) {
		await settings.update(name, value, vscode.ConfigurationTarget.Global);
	}
	try {
		return await action();
	} finally {
		for (const name of Object.keys(values)) {
			await settings.update(name, undefined, vscode.ConfigurationTarget.Global);
		}
	}
}

/**
 * Gives Dinkus time to finish with one request before the next test sends
 * another. Dinkus 1.16 mixed up its tabs when these tests sent it six requests
 * within two seconds: in one run it showed the text of one file under the tab
 * of another.
 */
async function letDinkusSettle(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 3000));
}

suite('extension', () => {
	test('is installed and registers the command once activated', async () => {
		const extension = vscode.extensions.getExtension(EXTENSION_ID);
		assert.ok(extension, `${EXTENSION_ID} is not installed in the test instance`);

		await extension.activate();

		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes(COMMAND_ID));
	});

	test('every menu entry is limited to local Markdown files on macOS, plus folders in the Explorer', () => {
		const extension = vscode.extensions.getExtension(EXTENSION_ID);
		assert.ok(extension);
		const menus = extension.packageJSON.contributes.menus as Record<string, MenuItem[]>;

		for (const [location, items] of Object.entries(menus)) {
			for (const item of items) {
				assert.strictEqual(item.command, COMMAND_ID);
				const conditions = (item.when ?? '').split(' && ');
				const kind =
					location === 'explorer/context'
						? '(resourceLangId == markdown || explorerResourceIsFolder)'
						: 'resourceLangId == markdown';
				for (const condition of ['isMac', 'resourceScheme == file', kind]) {
					assert.ok(conditions.includes(condition), `${location} is missing "${condition}"`);
				}
			}
		}
	});

	test('the Explorer entry sits below Open in Integrated Terminal for files and folders alike', () => {
		const extension = vscode.extensions.getExtension(EXTENSION_ID);
		assert.ok(extension);
		const menus = extension.packageJSON.contributes.menus as Record<string, MenuItem[]>;

		// One entry for both, so a file and a folder cannot end up in different places.
		assert.strictEqual(menus['explorer/context'].length, 1);
		const [section, position] = (menus['explorer/context'][0].group ?? '').split('@');
		assert.strictEqual(section, 'navigation');
		// VS Code's last entries in this section are the two terminal ones, at 30 and 31.
		assert.ok(Number(position) > 31, `position ${position} is not after VS Code's own entries`);
	});

	test('the title bar button has an icon file for light and for dark themes', async () => {
		const extension = vscode.extensions.getExtension(EXTENSION_ID);
		assert.ok(extension);
		const [command] = extension.packageJSON.contributes.commands as Array<{ icon: Record<string, string> }>;

		for (const theme of ['light', 'dark']) {
			const file = vscode.Uri.joinPath(extension.extensionUri, command.icon[theme]);
			const stat = await vscode.workspace.fs.stat(file);
			assert.ok(stat.size > 0, `${command.icon[theme]} is empty`);
		}
	});

	test('declines to open files that are not on the local disk', async () => {
		const remote = vscode.Uri.parse('vscode-remote://ssh-remote+host/home/someone/notes.md');
		const unsaved = vscode.Uri.parse('untitled:Untitled-1');

		assert.strictEqual(await vscode.commands.executeCommand(COMMAND_ID, remote), false);
		assert.strictEqual(await vscode.commands.executeCommand(COMMAND_ID, unsaved), false);
	});

	test('opens with paths, at the cursor line and in Edit mode until the settings say otherwise', () => {
		const extension = vscode.extensions.getExtension(EXTENSION_ID);
		assert.ok(extension);
		const properties = extension.packageJSON.contributes.configuration.properties;

		assert.strictEqual(properties['openInDinkus.openMethod'].default, 'paths');
		assert.strictEqual(properties['openInDinkus.openAtCursorLine'].default, true);
		assert.strictEqual(properties['openInDinkus.openInReadMode'].default, false);
		const settings = vscode.workspace.getConfiguration('openInDinkus');
		assert.strictEqual(settings.get('openMethod'), 'paths');
		assert.strictEqual(settings.get('openAtCursorLine'), true);
		assert.strictEqual(settings.get('openInReadMode'), false);
	});

	test('the method picker offers the three methods, each with a label and a description', () => {
		const extension = vscode.extensions.getExtension(EXTENSION_ID);
		assert.ok(extension);
		const picker = extension.packageJSON.contributes.configuration.properties['openInDinkus.openMethod'];

		assert.deepStrictEqual(picker.enum, [...OPEN_METHODS]);
		assert.deepStrictEqual(picker.enumItemLabels, [
			'Open with paths',
			'Open with CLI (experimental)',
			'Open with URL (experimental)',
		]);
		assert.strictEqual(picker.markdownEnumDescriptions.length, OPEN_METHODS.length);
	});

	// The tests from here to the end of the group really start Dinkus, so they
	// only run on request: `npm run test:dinkus`. Each passes when the request
	// was handed over. What Dinkus shows has to be checked by looking at it:
	// see "Testing" in DEVELOPMENT.md.
	for (const method of OPEN_METHODS) {
		test(`opens real files in Dinkus (${method})`, async function () {
			if (process.env.OPEN_IN_DINKUS_E2E !== '1') {
				this.skip();
			}
			const folder = vscode.workspace.workspaceFolders?.[0];
			assert.ok(folder, 'the examples folder should be open in the test instance');
			const sample = vscode.Uri.joinPath(folder.uri, 'sample.md');
			const tricky = vscode.Uri.joinPath(folder.uri, "tricky $(name) & 'quotes'.md");
			const images = vscode.Uri.joinPath(folder.uri, 'image-paths', 'images.md');
			for (const file of [sample, tricky, images]) {
				await vscode.workspace.fs.stat(file); // Fails here if an example file was moved.
			}

			// The same arguments the Explorer passes for a three-file selection.
			const opened = await withSettings({ openMethod: method }, () =>
				vscode.commands.executeCommand(COMMAND_ID, tricky, [sample, tricky, images]),
			);

			assert.strictEqual(opened, true);
			await letDinkusSettle();
		});
	}

	// The two methods that can carry a line. No arguments, as from the Command
	// Palette: the file in the active editor.
	test('opens a real file at the cursor line in Dinkus (cli)', async function () {
		if (process.env.OPEN_IN_DINKUS_E2E !== '1') {
			this.skip();
		}
		await showLinesFileAtLine(101);

		const opened = await withSettings({ openMethod: 'cli' }, () => vscode.commands.executeCommand(COMMAND_ID));

		assert.strictEqual(opened, true);
		await letDinkusSettle();
	});

	// Leaves Dinkus in Read mode: the Edit | Read switch in its title bar goes back.
	test('opens a real file at the cursor line and in Read mode in Dinkus (url)', async function () {
		if (process.env.OPEN_IN_DINKUS_E2E !== '1') {
			this.skip();
		}
		await showLinesFileAtLine(61);

		const opened = await withSettings({ openMethod: 'url', openInReadMode: true }, () =>
			vscode.commands.executeCommand(COMMAND_ID),
		);

		assert.strictEqual(opened, true);
		await letDinkusSettle();
	});

	// Last, because a folder window changes where Dinkus opens the files that follow.
	test('opens a real folder in Dinkus (paths)', async function () {
		if (process.env.OPEN_IN_DINKUS_E2E !== '1') {
			this.skip();
		}
		const folder = vscode.workspace.workspaceFolders?.[0];
		assert.ok(folder, 'the examples folder should be open in the test instance');

		// The same arguments the Explorer passes for a folder.
		const opened = await vscode.commands.executeCommand(COMMAND_ID, folder.uri, [folder.uri]);

		assert.strictEqual(opened, true);
	});

	test('runs on the local machine and declares its workspace trust support', () => {
		const extension = vscode.extensions.getExtension(EXTENSION_ID);
		assert.ok(extension);
		const manifest = extension.packageJSON;

		assert.deepStrictEqual(manifest.extensionKind, ['ui']);
		assert.strictEqual(manifest.capabilities.untrustedWorkspaces.supported, true);
		assert.strictEqual(manifest.dependencies, undefined, 'the extension should have no runtime dependencies');
	});
});
