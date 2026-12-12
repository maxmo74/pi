// Publish the patched coding-agent build to npm under this fork's scope.
//
// The repository keeps upstream package names so rebasing stays clean; the rename happens only in
// a staging copy of the published files. Run without --publish to stage and dry-run.
//
// Pushing a v<tag> runs .github/workflows/publish.yml, which builds, publishes through npm's
// trusted publishing and moves the update pointer, so --publish here is for the one publish that
// creates the package and for recovery when CI cannot run.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { hydrateModelCatalogBytes } from "./update-model-catalog-pin.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packageDir = join(repoRoot, "packages", "coding-agent");
const infoPath = join(repoRoot, "patch", "update-info.json");
const publishedName = "@maxmo74/pi-coding-agent";
const defaultNote =
	"Unofficial pi fork by maxmo74: session moves in the /resume picker, and a session another pi holds open is refused instead of silently forked. Built from upstream release tags; an upstream release this fork has not rebuilt is reported, not installed.";
// The registry page is where most people first read what a package is, and the manifest description is upstream's.
// Overridden at staging time so the fork's identity shows on npm without a tracked diff in the package manifest.
// Says what the fork changes and why, because the double-writer guard is the reason it is maintained.
const publishedDescription =
	"Unofficial pi fork by maxmo74. Adds a move action to the /resume picker, so a session recorded under another directory opens here without copying files, and refuses to open a session another pi process already holds, which silently forks its history (reported upstream as #11684 and declined). Builds are cut from upstream release tags. Not affiliated with pi.dev.";

function printUsage() {
	console.log(`Usage: node scripts/publish-patched.mjs [options]

Stages the patched coding-agent package under ${publishedName} for npm publishing.
Run \`node scripts/publish-patched.mjs --hydrate\` then \`npm run build:offline\` first: the staged
tree is copied from the current build output.

Options:
  --hydrate          Load model data from the pinned upstream pi-ai release and exit
  --publish          Publish the staged package instead of only preparing it
  --revision <n>     Patch revision; defaults to the next unused one in the registry
  --help             Show this usage
`);
}

const { values: options } = parseArgs({
	options: {
		hydrate: { type: "boolean", default: false },
		publish: { type: "boolean", default: false },
		revision: { type: "string" },
		help: { type: "boolean", default: false },
	},
});
if (options.help) {
	printUsage();
	process.exit(0);
}

if (options.hydrate) {
	const version = JSON.parse(readFileSync(join(repoRoot, "packages/ai/package.json"), "utf8")).version;
	const integrity = readFileSync(join(repoRoot, "patch/pi-ai.integrity"), "utf8").trim();
	const response = await fetch(`https://registry.npmjs.org/@earendil-works/pi-ai/-/pi-ai-${version}.tgz`);
	if (!response.ok) throw new Error(`pi-ai@${version} unavailable: HTTP ${response.status}`);
	const bytes = Buffer.from(await response.arrayBuffer());
	if (`sha512-${createHash("sha512").update(bytes).digest("base64")}` !== integrity) {
		throw new Error(`pi-ai@${version} does not match patch/pi-ai.integrity`);
	}
	// Read only data, never execute package code. Undo the API and type:id grouping for upstream's importer.
	const directory = mkdtempSync(join(tmpdir(), "pi-ai-"));
	try {
		const data = "package/dist/providers/data";
		execFileSync("tar", ["-xzf", "-", "-C", directory, data], { input: bytes });
		const catalog = {};
		for (const file of readdirSync(join(directory, data))) {
			if (file.startsWith(".") || !file.endsWith(".json")) continue;
			const groups = JSON.parse(readFileSync(join(directory, data, file), "utf8"));
			catalog[file.slice(0, -5)] = Object.values(groups).flatMap(Object.values);
		}
		hydrateModelCatalogBytes(repoRoot, Buffer.from(JSON.stringify(catalog)));
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
	console.log(`Model data hydrated from pinned @earendil-works/pi-ai@${version}`);
	process.exit(0);
}

function git(args) {
	return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
}

/** Versions npm already holds for this name; an unpublished package has none. */
function publishedVersions() {
	try {
		const output = execFileSync("npm", ["view", publishedName, "versions", "--json"], {
			cwd: repoRoot,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
		const parsed = JSON.parse(output);
		return typeof parsed === "string" ? [parsed] : parsed;
	} catch {
		return [];
	}
}

const source = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
const upstreamVersion = source.version;

// The registry decides the next revision, so releasing the same upstream version twice cannot
// collide with a version npm already holds, and npm versions are effectively immutable.
// The revision is a build counter for the whole fork, not a per-upstream-version one: it never resets,
// so a revision identifies exactly one published build and also says how many have shipped. Revisions
// 0-8 were numbered per upstream line and so were reused; the counter starts above every number that
// has ever been published, which keeps old and new builds distinguishable by number alone.
const FIRST_GLOBAL_REVISION = 15;
const registry = publishedVersions();
const revisions = registry
	.map((entry) => /-max\.(\d+)$/.exec(entry))
	.filter((match) => match)
	.map((match) => Number(match[1]));
const revision =
	options.revision === undefined
		? Math.max(...revisions, FIRST_GLOBAL_REVISION - 1) + 1
		: Number(options.revision);
if (!Number.isInteger(revision) || revision < 0) throw new Error(`Invalid revision: ${options.revision}`);
// A prerelease suffix rather than build metadata: semver ignores build metadata, so "1.4.0+max.1"
// never compares as newer than "1.4.0+max.0" and `pi update` would stop offering upgrades.
const version = `${upstreamVersion}-max.${revision}`;

// A tag push is what publishes, and npm versions are immutable, so a tag whose name disagrees with the
// version derived here would publish a build no tag points at (which has happened). Fail instead.
let checkedOutTag = "";
try {
	checkedOutTag = git(["describe", "--tags", "--exact-match", "HEAD"]);
} catch {
	// No tag on this commit: a branch build or workflow_dispatch, so there is nothing to agree with.
}
if (checkedOutTag && checkedOutTag !== `v${version}`) {
	throw new Error(`Checked-out tag ${checkedOutTag} does not match the version this build would publish, v${version}.`);
}

// npm refuses to publish a prerelease without an explicit tag, and this package never holds a
// non-prerelease version, so `latest` names the newest fork build and `npm i ${publishedName}`
// installs it. `pi update` is unaffected: it installs packageName@version from the pointer.
const publishTag = "latest";

// The published bundle inlines every workspace package, so a publish must name its source exactly.
const dirty = git(["status", "--porcelain", "--", "packages"]);
if (dirty) throw new Error("Commit or stash changes under packages/ before publishing.");
const sourceCommit = git(["rev-parse", "HEAD"]);

// dist/ is what ships, so a missing bundle means the build step was skipped rather than that the
// fork has no code yet.
if (!existsSync(join(packageDir, "dist", "bundle", "cli.js"))) {
	throw new Error("packages/coding-agent/dist/bundle/cli.js is missing. Run npm run build first.");
}

const staging = join(repoRoot, ".artifacts", "publish", version);
rmSync(staging, { recursive: true, force: true });
mkdirSync(staging, { recursive: true });
for (const entry of source.files) {
	const from = join(packageDir, entry);
	// npm packs only entries that exist, and this package lists a docs file that lives in docs/.
	if (!existsSync(from)) {
		console.log(`Skipping missing files entry: ${entry}`);
		continue;
	}
	cpSync(from, join(staging, entry), { recursive: true });
}

// npm ships README.md and LICENSE from the packed directory only, and the package directory has no
// LICENSE of its own. Compose both so the registry page says what this package is and carries the
// upstream license notice, while the fork notice stays in one file that survives rebases.
const forkNoticePath = join(repoRoot, "patch", "README.fork.md");
if (!existsSync(forkNoticePath)) {
	throw new Error("patch/README.fork.md is missing; the published README states what this fork is.");
}
const upstreamReadme = readFileSync(join(packageDir, "README.md"), "utf8");
const forkNotice = readFileSync(forkNoticePath, "utf8");
writeFileSync(join(staging, "README.md"), `${forkNotice.trimEnd()}\n\n${upstreamReadme.trimStart()}`);
cpSync(join(repoRoot, "LICENSE"), join(staging, "LICENSE"));

const published = {
	...source,
	name: publishedName,
	version,
	description: publishedDescription,
	// The staged tree holds build output and no sources, so lifecycle scripts that rebuild must go:
	// the package's prepublishOnly runs `clean` and would delete the bundle being published.
	scripts: {},
	publishConfig: { ...source.publishConfig, access: "public" },
	repository: { type: "git", url: "git+https://github.com/maxmo74/pi.git", directory: "packages/coding-agent" },
	piFork: { upstreamVersion, sourceCommit, builtAt: new Date().toISOString() },
};
writeFileSync(join(staging, "package.json"), `${JSON.stringify(published, null, "	")}\n`);
console.log(`Staged ${publishedName}@${version} in ${staging}`);
console.log(`Registry versions: ${registry.length ? registry.join(", ") : "none"}`);

if (!options.publish) {
	execFileSync("npm", ["publish", "--dry-run", "--tag", publishTag], { cwd: staging, stdio: "inherit" });
	console.log(`\nNext: node scripts/publish-patched.mjs --revision ${revision} --publish`);
	process.exit(0);
}

execFileSync("npm", ["publish", "--access", "public", "--tag", publishTag], { cwd: staging, stdio: "inherit" });

// `pi update` reads this file from the raw-hosted update-info branch, so it names the version just
// published.
const note = existsSync(infoPath) ? JSON.parse(readFileSync(infoPath, "utf8")).note || defaultNote : defaultNote;
writeFileSync(infoPath, `${JSON.stringify({ version, packageName: publishedName, note }, null, "	")}\n`);
console.log(`\nPublished ${publishedName}@${version}.`);
console.log(`Installs cannot update until this file reaches the update-info branch. A CI publish`);
console.log(`moves it in the same run; after publishing from here, push it with the git plumbing in`);
console.log(`FORK.md, "Publishing an update".`);
