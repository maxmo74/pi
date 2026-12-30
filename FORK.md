# pi fork

Personal fork of [pi](https://github.com/earendil-works/pi), published as `@maxmo74/pi-coding-agent`.
Built from upstream release tags; versions are `<upstream>-max.<revision>`, e.g. `1.12.0-max.22`.
From revision 22 onward, increment only for new fork features or fixes. Upstream-only ports, docs and
routine release maintenance keep the suffix. Only the full version identifies a published artifact.
Not affiliated with or endorsed by upstream.

## Changes vs upstream

This is the whole fork. Everything is under `packages/coding-agent/` except the release tooling.

| Change | Files |
| --- | --- |
| `Ctrl+Y` in the `/resume` picker moves a session that lives in another directory into the directory pi was started in, keeping its id and history. Configurable as `app.session.move`; when the highlighted session cannot be moved the key does its ordinary search-field job. | `src/core/session-move.ts` (new), `src/core/keybindings.ts`, `schemas/keybindings.schema.json`, `components/session-selector.ts`, `interactive-mode.ts` |
| A session that another running pi holds open is refused at every resume entry point, naming the pid. Two writers on one file fork its history and only the last branch stays visible, with no warning. `PI_ALLOW_SHARED_SESSION=1` resumes anyway. | `src/core/session-ownership.ts` (new), `src/main.ts`, `src/core/agent-session-runtime.ts` |
| The resume picker marks a session another running pi holds, with that pid, before it is chosen rather than after. The marker reads the same records the refusal reads, so a row that looks held is a row that opening refuses -- the two can never disagree. Rows stay selectable, because `PI_ALLOW_SHARED_SESSION` exists and reading what another shell is doing is legitimate. Scope is one user on one machine: the records sit in a per-uid directory under the temp dir, so a pi running as another user -- a service account, a browser terminal -- is not visible here. | `src/core/session-ownership.ts`, `components/session-selector.ts` |
| Deleting a session is refused while a registered pi holds it. A pi that reports no ownership -- any official install on Linux, which never registers -- does not block cleanup, because a delete is recoverable and a move is not. | `src/core/session-delete.ts` (new) |
| `pi update` resolves only from the npm scope this build was published in, and refuses a package name outside it. Upstream's advice to run pi.dev's installer is suppressed: it would install official pi over these patches. | `src/utils/version-check.ts`, `src/package-manager-cli.ts` |
| Deleting or moving a session keeps the picker where it was: the row on screen is corrected or removed instead of the list being re-read. A reload arrives in pages and the cursor gets clamped to the page in hand, so working near the bottom of a long list dropped it into the middle. Upstream fixed the same bug in v1.6.0 by re-finding the selection by path across partial reloads, which also covers their new rename. This is not a second fix for it: their re-find is what lands the cursor correctly here, and what remains is the in-place rewrite of the moved row's path and folder, which only a move can need because the move changes the key their re-find searches for, plus a delete that filters the cached list instead of re-reading a session store that reaches hundreds of megabytes. Checked against their mechanism in v1.7.0 and left alone. | `components/session-selector.ts` |
| A session whose file is already stored in the starting directory, but whose header names another one, is relabelled in place. Moving it used to refuse with "storage paths are identical", which was true and useless: the header was the only thing wrong. | `src/core/session-move.ts` |
| The resume picker's header names the directory it is offering sessions from, tail-fitted so a long path stays readable in a narrow window. Before it, working out which folder the list was showing meant choosing a session and looking. | `components/session-selector.ts` |
| The Google AI Ultra sign-in is refused, with the reason and what to do instead, so a `@maxmo74` build never authenticates through pi's Google OAuth client. The provider stays registered, so a model already selected keeps resolving and startup is unchanged; only the sign-in is refused. | `src/core/fork-provider-policy.ts` (new), `src/main.ts`, `src/modes/interactive/interactive-mode.ts` |
| Release tooling: build, rename, publish, and hydrate from the matching official `@earendil-works/pi-ai` npm release, verified against `patch/pi-ai.integrity`. Build-time only. | `scripts/publish-patched.mjs`, `.github/workflows/publish.yml`, `patch/` |
| This file, and the notice prepended to the published README. | `FORK.md`, `patch/README.fork.md` |
| The fork's own front door. The README replaces upstream's, so someone landing on the fork is not handed upstream's install instructions and package name as if they were ours, and the issue templates are cut back to the two that mean something here -- upstream's contribution-proposal and pi.dev package-report forms have no bots behind them on a fork. Neither file is packed into npm, so installs are unaffected. On a merge, keep ours: upstream's edits to its README are documentation that lives at pi.dev anyway. | `README.md`, `.github/ISSUE_TEMPLATE/` |

## Why these are not upstream

The session move was proposed in [pi#11583](https://github.com/earendil-works/pi/issues/11583) and
closed without action. The double-open guard was reported in
[pi#11684](https://github.com/earendil-works/pi/issues/11684) with a reproduction on two platforms
and closed `no-action`. Both live here instead. Nothing else about how pi works is changed.

The copy padding was patched here in `1.7.0-max.18` and `max.19` and then dropped. Upstream's
fullscreen copy path already trims each selected row, and `tuiMode`, `fullscreenCopyOnSelect` and
`outputPad` cover what a user actually sees, so the patch only changed the paths where the terminal
owns the selection. It was raised upstream by someone else as
[pi#11740](https://github.com/earendil-works/pi/issues/11740), which the auto-closer for new
contributors shut with no reply, so it was never reviewed. If it is revisited: look for an existing
setting first, and know that `packages/tui/test/truncated-text.test.ts` is an upstream test whose
whole purpose is asserting the padding, so going deeper means owning that file.

Upstream asks forks one thing: the Google AI Ultra sign-in uses a Google OAuth client Google approved for pi
alone (`PI_GOOGLE_AI_ULTRA_CLIENT` in `core/client-identity.ts`), and a fork is expected to register its own.
Registering one needs a Google Cloud project, so this fork refuses the sign-in instead of spending pi's client
on pi's quota and pi's standing with Google. `core/fork-provider-policy.ts` names the providers this fork will
not authenticate to and why, and both `/login` and `pi auth login` refuse them with that text. The provider
stays registered, so a model already selected keeps resolving and nothing about startup changes. Upstream's
constant is carried untouched and is now unreachable from a `@maxmo74` build.

The guard sits on the login paths only, so upstream keeps ownership of the provider list and of the login flow
and a merge reconciles neither; a further refused provider is one entry in `fork-provider-policy.ts`. Logout is
deliberately not refused, because refusing it would strand a credential stored by an older build of this fork,
whose refresh still uses pi's client -- `/logout google-ai-ultra` clears it.

## Cutting a release

Tag first; a tag push is what publishes. Build from the upstream release **tag**, never from `main`
ahead of it: the published manifest pins its sibling packages to the released version, so building
past the tag ships code that calls exports the pinned siblings do not have.

Review upstream CI failures on their merits. For each new upstream version, verify the matching
`pi-ai` release and commit its npm integrity value with the merge. Never refresh it automatically in CI.

```
git fetch --tags upstream
git worktree add -b release/<new> ../worktrees/release-<new> release/<prev>
cd ../worktrees/release-<new>
git merge --no-ff --no-commit v<new>
npm ci --ignore-scripts
npm view @earendil-works/pi-ai@<new> dist.integrity > patch/pi-ai.integrity
node scripts/publish-patched.mjs --hydrate          # model data by digest, not by live scrape
npm run build:offline && npm run check   # check needs the hydrated data
# Stage the pin, commit the merge, test and review before tagging.
```

Publishing is gated by the `macstudio-publish` environment, so a pushed tag pauses for approval on the
Actions run and someone has to click **Review deployments -> Approve** before npm sees anything. Two
things follow. Self-approval is allowed on purpose -- with a single account, a required different
reviewer would deadlock every release. And the environment name is load-bearing: renaming it, or
removing its reviewer, makes the gate silently decorative, because GitHub creates a missing environment
with no reviewers rather than failing the run. The publish job's first step now checks this rather than
trusting a gate that cannot report its own state from inside the run: a missing `macstudio-publish` fails the
publish outright, and a present environment whose reviewers the token cannot read warns without blocking, so
the check is never the reason a release cannot ship.

Write release commands with placeholders rather than pasting a previous release's numbers: a literal version
in this file goes stale silently, and one already did.

Release lines are disposable; tags are the record — which is why version numbers are never edited with a
blanket `sed`, either. When a line is superseded, push `archive/release-vX.Y.Z` at its tip, verify the peeled
commit matches, then delete the branch. Move a worktree with `git worktree move`; a plain `mv` orphans its
metadata, and a later `git worktree prune` deletes that metadata outright.

Hydrate before committing the merge, not just before building. Upstream's pre-commit hook runs
`npm run check`, so a merge commit made against an unhydrated checkout is refused -- and `--hydrate`
has to be re-run after any merge that moves the catalog pin.

For a fork feature or fix, increment `const revision` in `scripts/publish-patched.mjs` once before release.
The tag and any requested revision must match the script. Never republish the same full version: npm versions are
immutable and a tag pointing at no published artifact has happened before. Before tagging, replace the
version example in `README.md` and in the first line of this file: a landing page quoting the previous
release's number is the cheapest thing to get wrong and the first thing a visitor notices.

Two resolutions come up on almost every merge: `forkFromOwned` keeps our `withSessionFileUsage`
wrapper around whatever upstream passes to the `SessionManager` constructor, and the resume and fork
paths in `agent-session-runtime.ts` keep the refusal guard and the `finally` dispose while taking
upstream's `sessionDir` and `cwdOverride` arguments. Without the second one, a session resumed
through "continue in current cwd" or a custom `--session-dir` loses where it lives.
Everything the fork ships sits under `packages/coding-agent/` except the release tooling. `packages/tui`
is upstream's, unmodified. Confirm neither has spread before tagging:

```
git diff --name-only <upstream-tag>..HEAD -- packages/ai packages/agent   # must print nothing
git diff --name-only <upstream-tag>..HEAD -- packages/tui                 # must print nothing
```

`publish.yml` runs the suite, publishes through npm trusted publishing, and moves the `update-info`
pointer once npm actually serves the version. It is the only workflow enabled on the fork: upstream's
CI, Nix, npm audit, model-catalog publishing, preview packages and the issue and PR automation are all
disabled, because they build or publish things this fork does not ship, and several of them act on
issues. `gh workflow enable "<name>"` reverses any of them.

A merge can add workflow files, and GitHub registers those **enabled** -- but only once the file is
reachable from the default branch. So the check right after a merge passes and is worthless: it is
flipping the default branch to the new line that registers them. Re-check **after** moving the default
branch, every time. This is how `p4-mac` fired a scheduled macOS app build against `release/v1.9.0` on
2026-12-11 with the fork holding none of the signing secrets; `build` failed and the signing and
notarizing jobs were skipped, so nothing was published, but the ordering is the bug.

```
gh api repos/maxmo74/pi/actions/workflows --jq '.workflows[]
  | select(.state=="active" and .name != "Publish patched build") | .name'
  | while read -r w; do gh workflow disable "$w" --repo maxmo74/pi; done
```

## Testing

`npm run check`, plus the coding-agent suite. Upstream's `./test.sh` needs a Rust toolchain for
`packages/env` and cannot complete in this checkout; nothing in the fork's diff reaches it.

```
HOME=$(mktemp -d) npm test --workspace @earendil-works/pi-coding-agent
```

v1.10.0's Nix pin lacked `gpt-6.3-astra` despite the tag's tests requiring it. A live provider scrape
also gave incomplete data during `1.5.0-max.5`. Instead, `--hydrate` verifies the official npm tarball's
SHA-512 before extracting only provider data with `tar`. Upstream's importer regenerates the types.
Compare the resulting provider JSON files with the tarball; the generated `.manifest.json` can differ.
If the release is missing or the digest fails, stop rather than falling back to a live scrape.

Isolate with `HOME`, not `PI_CODING_AGENT_DIR`. Since v1.7.0 the resume command pi prints on exit gains
`--agent-dir <dir>` whenever the agent directory is not the default, so any non-default agent directory
makes upstream's own regression test `5080-signal-shutdown-extension-cleanup` fail on a checkout that
matches upstream exactly. A temporary `HOME` isolates more anyway: the agent directory, the settings, and
the session store.

`publish.yml` names one test file for the RHEL-family job, so an upstream change to vitest's project
layout can make that path resolve to nothing. v1.11.0 split the coding-agent suite into shared and
isolated projects and moved `test/session-delete.test.ts` into the isolated one; the default config
then excludes it and the job dies on "No test files found". It published `1.11.0-max.22` with its
Linux ownership check not run. The job now passes `--config vitest.isolated.config.ts`. If a release
fails that step without a test failure, look at which project owns the file before suspecting the code.
