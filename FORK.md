# pi fork

Personal fork of [pi](https://github.com/earendil-works/pi), published as `@maxmo74/pi-coding-agent`.
Built from upstream release tags; versions are `<upstream>-max.<build>`, e.g. `1.7.0-max.19`. The number
after `max.` counts builds of the whole fork and never resets, so it names exactly one published build.
(0 through 8 were numbered per upstream line and therefore repeat; the counter restarted at 15.)
Not affiliated with or endorsed by upstream.

## Changes vs upstream

This is the whole fork. Everything is under `packages/coding-agent/` except the release tooling.

| Change | Files |
| --- | --- |
| `Ctrl+Y` in the `/resume` picker moves a session that lives in another directory into the directory pi was started in, keeping its id and history. Configurable as `app.session.move`; when the highlighted session cannot be moved the key does its ordinary search-field job. | `src/core/session-move.ts` (new), `src/core/keybindings.ts`, `schemas/keybindings.schema.json`, `components/session-selector.ts`, `interactive-mode.ts` |
| A session that another running pi holds open is refused at every resume entry point, naming the pid. Two writers on one file fork its history and only the last branch stays visible, with no warning. `PI_ALLOW_SHARED_SESSION=1` resumes anyway. | `src/core/session-ownership.ts` (new), `src/main.ts`, `src/core/agent-session-runtime.ts` |
| Deleting a session is refused while a registered pi holds it. A pi that reports no ownership -- any official install on Linux, which never registers -- does not block cleanup, because a delete is recoverable and a move is not. | `src/core/session-delete.ts` (new) |
| `pi update` resolves only from the npm scope this build was published in, and refuses a package name outside it. Upstream's advice to run pi.dev's installer is suppressed: it would install official pi over these patches. | `src/utils/version-check.ts`, `src/package-manager-cli.ts` |
| Deleting or moving a session keeps the picker where it was: the row on screen is corrected or removed instead of the list being re-read. A reload arrives in pages and the cursor gets clamped to the page in hand, so working near the bottom of a long list dropped it into the middle. Upstream fixed the same bug in v1.6.0 by re-finding the selection by path across partial reloads, which also covers their new rename. This is not a second fix for it: their re-find is what lands the cursor correctly here, and what remains is the in-place rewrite of the moved row's path and folder, which only a move can need because the move changes the key their re-find searches for, plus a delete that filters the cached list instead of re-reading a session store that reaches hundreds of megabytes. Checked against their mechanism in v1.7.0 and left alone. | `components/session-selector.ts` |
| A session whose file is already stored in the starting directory, but whose header names another one, is relabelled in place. Moving it used to refuse with "storage paths are identical", which was true and useless: the header was the only thing wrong. | `src/core/session-move.ts` |
| Copying text out of the terminal copied its padding too. A row with nothing painted behind it was still padded out to the full terminal width, so a mouse selection over chat text picked up a right-hand margin and a run of trailing spaces. Those rows now stop after their content: rows that carry a background keep their fill, and no line's own content is altered. Blank rows get no left margin either, so a copied transcript does not arrive full of lines holding a single space. Deliberately left padding: TruncatedText (queued messages, the OAuth selector), because packages/tui/test/truncated-text.test.ts is an upstream test whose whole purpose is asserting the padding, so owning that file is a permanent merge conflict over two surfaces nobody copies from; and the right side of the editor and input field, because the cursor has to land on a written cell. The single leading space per line is upstream's indent, not filler, and removing it would change how pi looks. Nothing ghosts, because both renderers erase the whole row (`\x1b[2K`) before rewriting it. This is the only change outside `packages/coding-agent/` other than the release tooling. | `packages/tui/src/components/text.ts`, `packages/tui/src/components/markdown.ts`, `packages/tui/src/components/box.ts`, `packages/tui/test/no-copy-padding.test.ts` (new) |
| Release tooling: build, rename, publish, and hydration from the model catalog digest in `nix/model-catalog.json`, so a tag builds against the model data it was cut with rather than whatever the catalog serves that day. Since v1.6.0 that file is upstream's own and its pin matches, so it is read, not carried. Build-time only, nothing here runs in pi. | `scripts/publish-patched.mjs`, `.github/workflows/publish.yml`, `patch/` |
| This file, and the notice prepended to the published README. | `FORK.md`, `patch/README.fork.md` |
| The fork's own front door. The README replaces upstream's, so someone landing on the fork is not handed upstream's install instructions and package name as if they were ours, and the issue templates are cut back to the two that mean something here -- upstream's contribution-proposal and pi.dev package-report forms have no bots behind them on a fork. Neither file is packed into npm, so installs are unaffected. On a merge, keep ours: upstream's edits to its README are documentation that lives at pi.dev anyway. | `README.md`, `.github/ISSUE_TEMPLATE/` |

## Why these are not upstream

The session move was proposed in [pi#11583](https://github.com/earendil-works/pi/issues/11583) and
closed without action. The double-open guard was reported in
[pi#11684](https://github.com/earendil-works/pi/issues/11684) with a reproduction on two platforms
and closed `no-action`. Both live here instead. Nothing else about how pi works is changed.

The copy padding was raised by someone else as
[pi#11740](https://github.com/earendil-works/pi/issues/11740), which the auto-closer for new
contributors shut with no reply, so it was never reviewed. Raising it again is worth doing and has
deliberately been left for later: the argument is short, and their own renderers already erase each
row before rewriting it, which answers the obvious objection about ghosting. It should come from an
account that has not already had two issues closed `no-action`.

## Cutting a release

Tag first; a tag push is what publishes. Build from the upstream release **tag**, never from `main`
ahead of it: the published manifest pins its sibling packages to the released version, so building
past the tag ships code that calls exports the pinned siblings do not have.

```
git fetch --tags upstream
git worktree add -b release/v1.6.0 ../worktrees/release-v1.6.0 v1.6.0
cd ../worktrees/release-v1.6.0
git merge --no-ff release/v1.5.2                      # port with history, do not re-diff
npm ci --ignore-scripts
node scripts/publish-patched.mjs --hydrate          # model data by digest, not by live scrape
npm run build:offline && npm run check
git tag v1.7.0-max.17 && git push origin v1.7.0-max.17
```

The tag must match the version `publish-patched.mjs` derives from the registry -- one above the highest
`max.<build>` npm holds -- and it refuses to build when the two disagree, because npm versions are
immutable and a tag pointing at no published artifact has happened before. Before tagging, replace the
version example in `README.md` and in the first line of this file: a landing page quoting the previous
release's number is the cheapest thing to get wrong and the first thing a visitor notices.

Everything the fork ships sits under `packages/coding-agent/` except the release tooling and one
deliberate exception: the three `packages/tui` components listed above. Confirm the diff has not
spread before tagging:

```
git diff --name-only v1.7.0..HEAD -- packages/ai packages/agent   # must print nothing
git diff --name-only v1.7.0..HEAD -- packages/tui                # only the three components + their test
```

On a merge, upstream may have rewritten the padding in those components or added another one that
pads. Re-read the no-background branch in each. The rule is *add no filler, never touch the line's
own content*: an earlier cut of this patch trimmed each finished row, which stripped a trailing space
the pi logo authors its rows with, and only upstream's `first-time-setup` test caught it.

`publish.yml` runs the suite, publishes through npm trusted publishing, and moves the `update-info`
pointer once npm actually serves the version. It is the only workflow enabled on the fork: upstream's
CI, Nix, npm audit, model-catalog publishing, preview packages and the issue and PR automation are all
disabled, because they build or publish things this fork does not ship, and several of them act on
issues. `gh workflow enable "<name>"` reverses any of them.

A merge of a new upstream release can add workflow files, and GitHub registers those **enabled**. Anything
on a `schedule` then runs from the default branch, which is a release line, so a fork with no signing
secrets nightly-fails an upstream macOS app build. Re-check after every merge:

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

Isolate with `HOME`, not `PI_CODING_AGENT_DIR`. Since v1.7.0 the resume command pi prints on exit gains
`--agent-dir <dir>` whenever the agent directory is not the default, so any non-default agent directory
makes upstream's own regression test `5080-signal-shutdown-extension-cleanup` fail on a checkout that
matches upstream exactly. A temporary `HOME` isolates more anyway: the agent directory, the settings, and
the session store.
