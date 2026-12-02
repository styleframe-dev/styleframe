import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { classifyFile, detect, parseHunks } from "./detect-changes.mjs";

const SCRIPT = fileURLToPath(new URL("./detect-changes.mjs", import.meta.url));

const ALL = { code: true, docs: true, "run-integration": true };
const NONE = { code: false, docs: false, "run-integration": false };

const VERSIONS = {
	"@styleframe/config-vite": "3.1.3",
	"@styleframe/core": "3.8.1",
	"@styleframe/theme": "4.0.0",
};

/** One file's change, with each hunk given as `[removed, added]`. */
const file = (path, status = "M", hunks = []) => ({
	path,
	status,
	hunks: hunks.map(([removed, added]) => ({ removed, added })),
});

const run = (event, files, versions = VERSIONS) =>
	detect(event, () => ({ files, versions })).outputs;

// The lines of the "chore: update versions (#444)" commit, as Changesets wrote them.
const VERSION_PACKAGES = [
	file(".changeset/remove-theme-recipes-uxf-1154.md", "D"),
	file("theme/CHANGELOG.md"),
	file("theme/package.json", "M", [
		[['\t"version": "3.11.0",'], ['\t"version": "4.0.0",']],
		[
			[
				'\t\t"@styleframe/config-vite": "workspace:^3.1.2",',
				'\t\t"@styleframe/core": "workspace:^3.8.0",',
			],
			[
				'\t\t"@styleframe/config-vite": "workspace:^3.1.3",',
				'\t\t"@styleframe/core": "workspace:^3.8.1",',
			],
		],
	]),
	file("pnpm-lock.yaml", "M", [
		[["        specifier: workspace:^3.1.2"], ["        specifier: workspace:^3.1.3"]],
		[["        specifier: workspace:^3.11.0"], ["        specifier: workspace:^4.0.0"]],
	]),
];

describe("detect", () => {
	it("skips everything on the Version Packages diff, as a pull request and as a push", () => {
		assert.deepEqual(run("pull_request", VERSION_PACKAGES), NONE);
		assert.deepEqual(run("push", VERSION_PACKAGES), NONE);
	});

	it("skips everything on a Markdown-only diff", () => {
		const files = [
			file(".changeset/new-feature.md", "A"),
			file("README.md"),
			file("engine/core/AGENTS.md"),
			file("LICENSE"),
			file(".git-blame-ignore-revs"),
		];
		assert.deepEqual(run("pull_request", files), NONE);
	});

	it("runs only Build Docs on a docs-content diff", () => {
		const expected = { code: false, docs: true, "run-integration": false };
		assert.deepEqual(
			run("pull_request", [file("apps/docs/content/changelog/3.11.0.md", "A")]),
			expected,
		);
		assert.deepEqual(run("push", [file("apps/docs/public/og/license.png")]), expected);
	});

	it("runs everything on a source diff", () => {
		assert.deepEqual(run("pull_request", [file("engine/core/src/index.ts")]), ALL);
		assert.deepEqual(run("push", [file("theme/src/index.ts"), file("README.md")]), ALL);
	});

	it("runs integration on a pull request only for engine or tooling code, as before", () => {
		assert.equal(run("pull_request", [file("theme/src/index.ts")])["run-integration"], false);
		assert.equal(run("pull_request", [file("tooling/cli/src/index.ts")])["run-integration"], true);
		assert.equal(
			run("pull_request", [file("engine/core/README.md"), file("theme/x.ts")])["run-integration"],
			false,
		);
	});

	it("runs everything on any event other than a pull request or a push", () => {
		for (const event of ["workflow_dispatch", "schedule", "merge_group", ""]) {
			assert.deepEqual(detect(event, () => assert.fail("loaded the diff")).outputs, ALL);
		}
	});

	it("fails open when reading the diff throws or returns something malformed", () => {
		const thrown = detect("push", () => {
			throw new Error("bad object deadbeef");
		});
		assert.deepEqual(thrown.outputs, ALL);
		assert.match(thrown.warning, /deadbeef/);

		const malformed = detect("pull_request", () => ({ files: "not a list", versions: {} }));
		assert.deepEqual(malformed.outputs, ALL);
		assert.ok(malformed.warning);
	});
});

describe("classifyFile", () => {
	const pkg = (removed, added) =>
		classifyFile(file("theme/package.json", "M", [[removed, added]]), VERSIONS);
	const dep = (name, value) => `\t\t"${name}": "${value}",`;

	it("ignores workspace ranges moved to the head version, or to a bare prefix", () => {
		assert.equal(
			pkg(
				[dep("@styleframe/core", "workspace:^3.8.0")],
				[dep("@styleframe/core", "workspace:~3.8.1")],
			),
			"ignored",
		);
		assert.equal(
			pkg(
				[dep("@styleframe/core", "workspace:^3.8.0")],
				[dep("@styleframe/core", "workspace:3.8.1")],
			),
			"ignored",
		);
		assert.equal(
			pkg([dep("@styleframe/core", "workspace:^3.8.0")], [dep("@styleframe/core", "workspace:^")]),
			"ignored",
		);
		assert.equal(
			pkg([dep("@styleframe/core", "workspace:^3.8.0")], [dep("@styleframe/core", "workspace:*")]),
			"ignored",
		);
	});

	it("counts every other package.json change as code", () => {
		const cases = [
			// A script change.
			[['\t\t"build": "tsdown",'], ['\t\t"build": "tsdown --minify",']],
			// A workspace range that doesn't match the head version.
			[
				[dep("@styleframe/core", "workspace:^3.8.0")],
				[dep("@styleframe/core", "workspace:^3.9.0")],
			],
			// A workspace range for a package that isn't in the workspace.
			[[dep("@other/pkg", "workspace:^1.0.0")], [dep("@other/pkg", "workspace:^1.0.1")]],
			// A registry range moved to a workspace range.
			[[dep("@styleframe/core", "^3.8.0")], [dep("@styleframe/core", "workspace:^3.8.1")]],
			// A renamed key.
			[
				[dep("@styleframe/core", "workspace:^3.8.0")],
				[dep("@styleframe/theme", "workspace:^4.0.0")],
			],
			// An added dependency.
			[[], [dep("@styleframe/core", "workspace:^3.8.1")]],
			// An empty workspace range.
			[[dep("@styleframe/core", "workspace:^3.8.0")], [dep("@styleframe/core", "workspace:")]],
		];
		for (const [removed, added] of cases) {
			assert.equal(pkg(removed, added), "code", added.join());
		}
	});

	it("counts an added, deleted or hunkless package.json as code", () => {
		const bump = [[['\t"version": "1.0.0",'], ['\t"version": "1.0.1",']]];
		assert.equal(classifyFile(file("theme/package.json", "A", bump), VERSIONS), "code");
		assert.equal(classifyFile(file("theme/package.json", "D", bump), VERSIONS), "code");
		assert.equal(classifyFile(file("theme/package.json", "M"), VERSIONS), "code");
	});

	it("counts any lockfile change beyond workspace specifiers as code", () => {
		const lock = (removed, added) =>
			classifyFile(file("pnpm-lock.yaml", "M", [[removed, added]]), VERSIONS);
		assert.equal(lock(["  specifier: 'workspace:*'"], ["  specifier: 'workspace:^'"]), "ignored");
		assert.equal(lock(["    version: 3.2.4"], ["    version: 3.2.5"]), "code");
		assert.equal(lock(["  specifier: ^1.0.0"], ["  specifier: ^1.0.1"]), "code");
		assert.equal(lock([], ["    deprecated: use something else"]), "code");
		assert.equal(
			lock(["    specifier: workspace:^1.0.0"], ["  specifier: workspace:^1.0.1"]),
			"code",
		);
	});

	it("counts config, workflows and unknown files as code", () => {
		for (const path of [
			".github/workflows/ci.yml",
			".github/scripts/detect-changes.mjs",
			".claude/settings.json",
			".changeset/config.json",
			"turbo.json",
			"apps/docs/app/pages/index.vue",
			"apps/docs/public/logo.svg",
			"some-new-file",
		]) {
			assert.equal(classifyFile(file(path), VERSIONS), "code", path);
		}
	});
});

describe("parseHunks", () => {
	it("reads the removed and added lines of a zero-context diff", () => {
		const diff = [
			"diff --git a/package.json b/package.json",
			"--- a/package.json",
			"+++ b/package.json",
			"@@ -3 +3 @@",
			'-\t"version": "1.0.0",',
			'+\t"version": "1.0.1",',
			"@@ -9,0 +10 @@",
			"+--flag",
			String.raw`\ No newline at end of file`,
		].join("\n");
		assert.deepEqual(parseHunks(diff), [
			{ removed: ['\t"version": "1.0.0",'], added: ['\t"version": "1.0.1",'] },
			{ removed: [], added: ["--flag"] },
		]);
	});
});

describe("the command line", () => {
	const cli = (env) =>
		spawnSync(process.execPath, [SCRIPT], {
			encoding: "utf8",
			env: { PATH: process.env.PATH, ...env },
		});

	it("fails open with a warning when the base isn't a commit", () => {
		for (const base of ["0000000000000000000000000000000000000000", "deadbeef", ""]) {
			const { status, stdout } = cli({ EVENT_NAME: "push", BASE_SHA: base });
			assert.equal(status, 0);
			assert.match(stdout, /::warning /);
			assert.match(stdout, /code=true\ndocs=true\nrun-integration=true/);
		}
	});
});
