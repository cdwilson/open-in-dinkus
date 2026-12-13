// Prints the description for the GitHub release of a version: the section of
// that version in CHANGELOG.md, followed by the link that compares it with the
// version before it. Wrapped lines are joined, because GitHub starts a new
// line at every line break in a release description.
//   node release-notes.mjs          for the version in package.json
//   node release-notes.mjs 0.2.0    for the version given
// "The changelog" in DEVELOPMENT.md says where this is used.
import fs from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';

const here = new URL('./', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, here), 'utf8');

const version = process.argv[2] ?? JSON.parse(read('package.json')).version;
const lines = read('CHANGELOG.md').split('\n');

// "## [0.3.0] - 2026-12-12". The file as it was up to 0.2.0 has "## 0.2.0".
const heading = new RegExp(`^## \\[?${version.replaceAll('.', '\\.')}\\]?( |$)`);
/** A link definition at the end of the file: "[0.3.0]: https://…". */
const LINK = /^\[([^\]]+)\]: (\S+)$/;
/** A line that starts something of its own: a heading, a list item, a quote or a table row. */
const STARTS_BLOCK = /^\s*(#{1,6} |[-*+] |\d+[.)] |>|\|)/;
const FENCE = /^\s*(```|~~~)/;

const start = lines.findIndex((line) => heading.test(line));
if (start < 0) {
	process.stderr.write(`CHANGELOG.md has no section for ${version}\n`);
	process.exit(1);
}
let end = lines.findIndex((line, index) => index > start && (line.startsWith('## ') || LINK.test(line)));
if (end < 0) {
	end = lines.length;
}

const notes = [];
let fenced = false;
for (const line of lines.slice(start + 1, end)) {
	const previous = notes.at(-1);
	if (FENCE.test(line)) {
		fenced = !fenced;
		notes.push(line);
	} else if (
		fenced ||
		line.trim() === '' ||
		STARTS_BLOCK.test(line) ||
		previous === undefined ||
		previous.trim() === '' ||
		/^#{1,6} /.test(previous) ||
		FENCE.test(previous)
	) {
		notes.push(line);
	} else {
		// The rest of a wrapped paragraph or list item.
		notes[notes.length - 1] = `${previous} ${line.trim()}`;
	}
}
while (notes.length > 0 && notes[0].trim() === '') {
	notes.shift();
}
while (notes.length > 0 && notes.at(-1).trim() === '') {
	notes.pop();
}

const link = lines.map((line) => LINK.exec(line)).find((match) => match?.[1] === version)?.[2];
if (link?.includes('/compare/')) {
	notes.push('', `**Full Changelog**: ${link}`);
}

process.stdout.write(`${notes.join('\n')}\n`);
