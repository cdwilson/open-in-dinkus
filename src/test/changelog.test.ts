import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';

const EXTENSION_ID = 'cdwilson.open-in-dinkus';
const REPOSITORY = 'https://github.com/cdwilson/open-in-dinkus';
/** The kinds of change Keep a Changelog 1.1.0 names. */
const GROUPS = ['Added', 'Changed', 'Deprecated', 'Removed', 'Fixed', 'Security'];
/** `[0.2.0] - 2026-11-16`, with ` [YANKED]` after it for a version that was withdrawn. */
const VERSION_HEADING = /^\[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})( \[YANKED\])?$/;

interface Section {
	/** `Unreleased`, or a version number. */
	name: string;
	/** The day the version was tagged, as year-month-day. Unreleased has none. */
	date?: string;
	/** The `###` headings under it, top to bottom. */
	groups: string[];
}

interface Changelog {
	text: string;
	/** The `##` sections, top to bottom. */
	sections: Section[];
	/** The link definitions at the end of the file, by name in lower case. */
	links: Map<string, string>;
}

function readChangelog(): Changelog {
	const extension = vscode.extensions.getExtension(EXTENSION_ID);
	assert.ok(extension, `${EXTENSION_ID} is not installed in the test instance`);
	const text = fs.readFileSync(path.join(extension.extensionPath, 'CHANGELOG.md'), 'utf8');

	const sections: Section[] = [];
	const links = new Map<string, string>();
	for (const line of text.split('\n')) {
		const link = /^\[([^\]]+)\]: (\S+)$/.exec(line);
		if (link) {
			links.set(link[1].toLowerCase(), link[2]);
		} else if (line.startsWith('## ')) {
			const heading = line.slice(3);
			const version = VERSION_HEADING.exec(heading);
			assert.ok(
				heading === '[Unreleased]' || version,
				`"${line}" is neither "## [Unreleased]" nor like "## [0.2.0] - 2026-11-16"`,
			);
			sections.push({ name: version ? version[1] : 'Unreleased', date: version?.[2], groups: [] });
		} else if (line.startsWith('### ')) {
			assert.ok(sections.length > 0, `"${line}" comes before the first version`);
			sections[sections.length - 1].groups.push(line.slice(4));
		}
	}
	return { text, sections, links };
}

// CHANGELOG.md follows https://keepachangelog.com/en/1.1.0/. "The changelog"
// in DEVELOPMENT.md says how it is kept.
suite('CHANGELOG.md', () => {
	test('says which format it follows', () => {
		const { text } = readChangelog();

		assert.ok(text.startsWith('# Changelog\n'));
		assert.ok(text.includes('https://keepachangelog.com/en/1.1.0/'));
	});

	test('has Unreleased at the top, then a dated section for each version, the newest first', () => {
		const { sections } = readChangelog();

		assert.strictEqual(sections[0]?.name, 'Unreleased');
		const versions = sections.slice(1);
		assert.ok(versions.length > 0);
		assert.strictEqual(new Set(versions.map((section) => section.name)).size, versions.length, 'a version is listed twice');
		for (const [index, section] of versions.entries()) {
			assert.ok(section.date && !Number.isNaN(Date.parse(section.date)), `${section.name} has no real date`);
			if (index > 0) {
				// Year-month-day dates sort as text.
				assert.ok(section.date <= (versions[index - 1].date ?? ''), `${section.name} is newer than the version above it`);
			}
		}
	});

	test('groups the changes of each version by kind, each kind once', () => {
		const { sections } = readChangelog();

		for (const section of sections) {
			for (const group of section.groups) {
				assert.ok(GROUPS.includes(group), `"### ${group}" under ${section.name} is not one of: ${GROUPS.join(', ')}`);
			}
			assert.strictEqual(new Set(section.groups).size, section.groups.length, `${section.name} has a kind twice`);
		}
	});

	test('has a link for every section, defined at the end of the file', () => {
		const { sections, links } = readChangelog();

		for (const section of sections) {
			const link = links.get(section.name.toLowerCase());
			assert.ok(link, `there is no "[${section.name}]: …" line`);
			assert.ok(link.startsWith(`${REPOSITORY}/`), `the link of ${section.name} is not to this repository`);
			const end = section.name === 'Unreleased' ? '...HEAD' : `v${section.name}`;
			assert.ok(link.endsWith(end), `the link of ${section.name} should end with ${end}`);
		}
	});

	test('has a section for the version in package.json', () => {
		const extension = vscode.extensions.getExtension(EXTENSION_ID);
		assert.ok(extension);
		const version = extension.packageJSON.version as string;

		const { sections } = readChangelog();
		assert.ok(
			sections.some((section) => section.name === version),
			`CHANGELOG.md has no "## [${version}] - <date>" section`,
		);
	});
});
