import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * /changelog lists every entry, each under its own <h2> title, so the entries'
 * notes sections sit one level below it as <h3>s with no id: every entry has a
 * "New" section, and shared ids would send each self-link to the first one.
 * An entry's own page keeps its sections as <h2>s with their ids.
 *
 * Requires a prior build, like og-images.build.test.ts.
 */

const OUTPUT = fileURLToPath(new URL("../.output/public", import.meta.url));
const ENTRIES = fileURLToPath(new URL("../content/changelog", import.meta.url));

// The changelog entry outline's sections, as their slugs.
const SECTIONS = new Set(["breaking-changes", "new", "improved", "fixed", "notes"]);

const read = (path: string) => readFileSync(`${OUTPUT}/${path}`, "utf8");

const headings = (html: string) =>
	[...html.matchAll(/<h([1-6])([^>]*)>([\s\S]*?)<\/h\1>/g)].map(([, level, attrs, inner]) => ({
		level: Number(level),
		id: attrs.match(/\sid="([^"]+)"/)?.[1],
		text: inner
			.replaceAll(/<[^>]+>/g, "")
			.trim()
			.toLowerCase()
			.replaceAll(/\s+/g, "-"),
	}));

describe("/changelog", () => {
	const html = read("changelog.html");
	const all = headings(html);

	it("repeats no heading id", () => {
		const ids = all.flatMap(({ id }) => (id ? [id] : []));
		const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
		expect(repeated).toEqual([]);
	});

	it("has one <h2> per entry, its title", () => {
		const entries = readdirSync(ENTRIES).filter((file) => file.endsWith(".md"));
		expect(all.filter(({ level }) => level === 2)).toHaveLength(entries.length);
	});

	it("renders every notes section as an <h3> with no id", () => {
		const sections = all.filter(({ text }) => SECTIONS.has(text));
		expect(sections.length).toBeGreaterThan(0);
		expect(sections.filter(({ level, id }) => level !== 3 || id)).toEqual([]);
	});
});

describe("an entry's own page", () => {
	it("keeps its sections' <h2> anchors", () => {
		const ids = headings(read("changelog/3.4.0.html"))
			.filter(({ level }) => level === 2)
			.map(({ id }) => id);
		expect(ids).toEqual(expect.arrayContaining(["breaking-changes", "new", "improved"]));
	});
});
