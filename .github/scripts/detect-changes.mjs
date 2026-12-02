#!/usr/bin/env node
// Decides which CI jobs a change needs, for the `detect-changes` job in `.github/workflows/ci.yml`.
//
// Each changed file is ignored, docs or code:
//
// - Ignored, since no job reads it:
//   - any `*.md` outside `apps/docs/content/`, like `CHANGELOG.md`, `.changeset/*.md`, READMEs,
//     `AGENTS.md` and the GitHub templates (`oxfmt.config.mts` ignores `**/*.md`);
//   - any `LICENSE` file, and `.git-blame-ignore-revs`;
//   - a `package.json` whose changed lines only bump `version`, or move a `workspace:` range to the
//     version the named workspace package has at head, as Changesets does;
//   - a root `pnpm-lock.yaml` whose changed lines are only `specifier: workspace:…` lines.
// - Docs, read only by Build Docs: `apps/docs/content/**/*.md`, and images and videos under
//   `apps/docs/public/`.
// - Code: everything else. That includes package sources and tests, the lockfile, `package.json`,
//   build and tool config, every workflow and this script. `oxfmt --check` reads every other
//   non-Markdown file, so an unknown file counts as code.
//
// So the Version Packages PR, and the push that merges it, skip the suite. A release whose
// `pnpm install` changes the lockfile beyond `specifier:` lines, like a new resolution, runs it.
//
// Outputs, each `true` or `false`:
//
// - `code`: any code file. Gates every build, lint, type and test job.
// - `docs`: any code or docs file. Gates Build Docs.
// - `run-integration`: on a pull request, a code file under `engine/` or `tooling/`; on a push,
//   the same as `code`. Gates Integration Tests.
//
// A pull request is judged by its net diff (`BASE_SHA` is the merge base), and a push by
// `BASE_SHA..HEAD_SHA`. Any other event, like `workflow_dispatch` or `schedule`, runs every job,
// and so does any error: the script warns and sets every output to `true`.
//
// Run it locally with `EVENT_NAME=push BASE_SHA=<sha> HEAD_SHA=<sha> node <this file>`, and test it
// with `node --test .github/scripts/detect-changes.test.mjs`.

import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const ALL = { code: true, docs: true, "run-integration": true };

const DOCS_CONTENT = "apps/docs/content/";
const DOCS_MEDIA = /^apps\/docs\/public\/.+\.(png|jpe?g|gif|webp|avif|ico|mp4|webm)$/;
const IGNORED_FILES = new Set(["LICENSE", ".git-blame-ignore-revs"]);
const INTEGRATION_PATHS = /^(engine|tooling)\//;

// `"key": "value",`, as `package.json` holds a version or a dependency range.
const JSON_STRING_ENTRY = /^(\s*)"([^"]+)":\s*"([^"]*)"(,?)\s*$/;
// `specifier: workspace:^1.2.3`, quoted or not, as `pnpm-lock.yaml` records a workspace range.
const LOCK_WORKSPACE_SPECIFIER = /^(\s*)specifier: (['"]?)workspace:[^'"\s]+\2\s*$/;
const WORKSPACE_RANGE = /^workspace:([\^~]?)(.*)$/;

/**
 * Splits a `git diff -U0` of one file into hunks of removed and added lines.
 *
 * @param {string} diff
 * @returns {{ removed: string[], added: string[] }[]}
 */
export function parseHunks(diff) {
	const hunks = [];
	let hunk;
	for (const line of diff.split("\n")) {
		if (line.startsWith("@@")) {
			hunk = { removed: [], added: [] };
			hunks.push(hunk);
		} else if (hunk && line.startsWith("-")) {
			hunk.removed.push(line.slice(1));
		} else if (hunk && line.startsWith("+")) {
			hunk.added.push(line.slice(1));
		}
	}
	return hunks;
}

/** Whether every hunk pairs its removed and added lines one to one, and `isBump` holds for each pair. */
function onlyBumps(hunks, isBump) {
	return (
		hunks.length > 0 &&
		hunks.every(
			({ removed, added }) =>
				removed.length === added.length && removed.every((line, i) => isBump(line, added[i])),
		)
	);
}

function isPackageJsonBump(before, after, versions) {
	const a = JSON_STRING_ENTRY.exec(before);
	const b = JSON_STRING_ENTRY.exec(after);
	if (!a || !b || a[1] !== b[1] || a[2] !== b[2] || a[4] !== b[4]) {
		return false;
	}
	const [, , key, oldValue] = a;
	const newValue = b[3];
	if (key === "version") {
		return true;
	}
	const range = WORKSPACE_RANGE.exec(newValue);
	if (!oldValue.startsWith("workspace:") || !range) {
		return false;
	}
	const [, prefix, version] = range;
	if (version === "") {
		return prefix !== "";
	}
	return version === "*" ? prefix === "" : version === versions[key];
}

function isLockSpecifierBump(before, after) {
	const a = LOCK_WORKSPACE_SPECIFIER.exec(before);
	const b = LOCK_WORKSPACE_SPECIFIER.exec(after);
	return Boolean(a && b && a[1] === b[1]);
}

/**
 * Sorts one changed file into `ignored`, `docs` or `code`.
 *
 * @param {{ path: string, status: string, hunks?: { removed: string[], added: string[] }[] }} file
 *   `status` is git's letter (`A`, `D`, `M`, …), and `hunks` are needed only for a modified
 *   `package.json` or `pnpm-lock.yaml`.
 * @param {Record<string, string>} versions Each workspace package's version at head, by name.
 */
export function classifyFile({ path, status, hunks = [] }, versions) {
	const name = path.slice(path.lastIndexOf("/") + 1);
	if (path.startsWith(DOCS_CONTENT) && path.endsWith(".md")) {
		return "docs";
	}
	if (DOCS_MEDIA.test(path)) {
		return "docs";
	}
	if (path.endsWith(".md") || IGNORED_FILES.has(name)) {
		return "ignored";
	}
	if (status === "M" && name === "package.json") {
		return onlyBumps(hunks, (a, b) => isPackageJsonBump(a, b, versions)) ? "ignored" : "code";
	}
	if (status === "M" && path === "pnpm-lock.yaml") {
		return onlyBumps(hunks, isLockSpecifierBump) ? "ignored" : "code";
	}
	return "code";
}

/**
 * Works out the outputs for an event and its changed files.
 *
 * @param {string} event `github.event_name`.
 * @param {() => { files: Parameters<typeof classifyFile>[0][], versions: Record<string, string> }} load
 *   Reads the changed files, called only for `pull_request` and `push`.
 * @returns {{ outputs: typeof ALL, classes: [string, string][], warning?: string }}
 */
export function detect(event, load) {
	if (event !== "pull_request" && event !== "push") {
		return { outputs: ALL, classes: [] };
	}
	try {
		const { files, versions } = load();
		const classes = files.map((file) => [file.path, classifyFile(file, versions)]);
		const code = classes.filter(([, kind]) => kind === "code").map(([path]) => path);
		const docs = code.length > 0 || classes.some(([, kind]) => kind === "docs");
		const integration =
			event === "push" ? code.length > 0 : code.some((path) => INTEGRATION_PATHS.test(path));
		return { outputs: { code: code.length > 0, docs, "run-integration": integration }, classes };
	} catch (error) {
		return { outputs: ALL, classes: [], warning: `${error.message ?? error}`.trim() };
	}
}

function git(...args) {
	return execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

/** Reads the changed files between two commits, and the workspace's versions at the second. */
function loadFromGit(base, head) {
	if (!/^[0-9a-f]{40}$/.test(base) || /^0+$/.test(base)) {
		throw new Error(`BASE_SHA is "${base}", not a commit SHA`);
	}
	const entries = git("diff", "--no-renames", "--name-status", "-z", base, head, "--")
		.split("\0")
		.filter(Boolean);
	const files = [];
	for (let i = 0; i < entries.length; i += 2) {
		const [status, path] = [entries[i], entries[i + 1]];
		const needsLines =
			status === "M" && (path.endsWith("package.json") || path === "pnpm-lock.yaml");
		const hunks = needsLines
			? parseHunks(git("diff", "--no-renames", "-U0", base, head, "--", path))
			: [];
		files.push({ path, status, hunks });
	}
	const versions = {};
	if (files.some(({ path, status }) => status === "M" && path.endsWith("package.json"))) {
		const manifests = git("ls-tree", "-r", "-z", "--name-only", head)
			.split("\0")
			.filter((path) => path === "package.json" || path.endsWith("/package.json"));
		for (const path of manifests) {
			const { name, version } = JSON.parse(git("show", `${head}:${path}`));
			if (name && version) {
				versions[name] = version;
			}
		}
	}
	return { files, versions };
}

function main() {
	const { EVENT_NAME = "", BASE_SHA = "", HEAD_SHA = "HEAD" } = process.env;
	const { outputs, classes, warning } = detect(EVENT_NAME, () =>
		loadFromGit(BASE_SHA, git("rev-parse", "--verify", `${HEAD_SHA}^{commit}`).trim()),
	);
	if (warning) {
		// A workflow command ends at the line break, so its message escapes `%` and line breaks.
		const message = `${warning}. Running every job.`
			.replaceAll("%", "%25")
			.replaceAll("\r", "%0D")
			.replaceAll("\n", "%0A");
		process.stdout.write(`::warning title=Detect Changes::${message}\n`);
	}

	const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`);
	process.stdout.write(`${lines.join("\n")}\n`);
	if (process.env.GITHUB_OUTPUT) {
		appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
	}

	if (process.env.GITHUB_STEP_SUMMARY) {
		const rows = classes.map(
			([path, kind]) => `| \`${path.replaceAll("|", String.raw`\|`)}\` | ${kind} |`,
		);
		const summary = [
			`### Detect Changes (${EVENT_NAME || "no event"})`,
			"",
			...lines.map((line) => `- \`${line}\``),
			...(warning ? ["", `Every job runs: ${warning}.`] : []),
			...(rows.length ? ["", "| File | Class |", "| --- | --- |", ...rows] : []),
			"",
		];
		appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n"));
	}
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	main();
}
