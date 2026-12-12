# Pi Server: resume a conversation from another terminal

**Investigation, 12 December 2026.** No server feature ships in Pi Max. We tested an unmodified upstream P4 build, not a remote terminal client. The next step is a small experiment outside the fork, not a commitment to maintain a server.

## What should happen when I switch machines?

Open a terminal on machine B, find a conversation started on machine A, see who owns it and continue without opening a second writer. Keep the native terminal experience. Leave ordinary local Pi offline and unchanged. The important question is **where the next shell command runs**.

| Choice | Resume here | Attach to a worker |
| --- | --- | --- |
| Conversation | Central history, exclusive client lease | History owned by the worker |
| Models, credentials, tools and files | Machine B | Execution host A |
| Terminal disconnects | Client may stop; recover pending changes | Healthy worker continues |
| Best candidate | Separate session service | P4 terminal client or standalone worker host |

These are alternatives, not mandatory phases. A remote terminal alone does not move a project. Show storage, execution host and working directory before the first prompt. Confirm a change of context before tools run; never silently reinterpret absolute paths or assume matching Git revisions.

## What we checked

- **Pi Max:** `Ctrl+Y` preserves identity and history across a local move. The [ownership guard](packages/coding-agent/src/core/session-ownership.ts) addresses two local writers ([#11684](https://github.com/earendil-works/pi/issues/11684)). Local PID checks cannot establish ownership across hosts. A lock service plus ordinary file sync would not prevent stale replicas overwriting history.
- **Storage:** [SessionManager](https://github.com/earendil-works/pi/blob/v1.10.0/packages/coding-agent/src/core/session-manager.ts) uses synchronous filesystem operations on the write path. A network-backed `append()` returning a promise is not a drop-in replacement. We have not established whether extension hooks can stop every write, session switch and tool dispatch after lease loss.
- **[P4 at upstream v1.10.0](https://github.com/earendil-works/pi/tree/v1.10.0/apps/p4)** (`23b38e60d`, private package version `0.0.1`): server with session workers and a browser UI. The CLI manages the server and prints an owner link. A shell inside the browser is not a terminal chat client. We found no P4 chat TUI in this checkout. Worker exclusivity, detachable interaction and compatibility with existing JSONL sessions remain unverified.
- **Upstream intent:** [P3's terminal brief](https://github.com/earendil-works/pi/commit/8230987670a1ddd534c1ee3926321522b86aec1d) proposed a live session list and a sandboxed terminal client. It was a proposal, not an implementation. [P3 was removed](https://github.com/earendil-works/pi/commit/14a5a08fe). [Chord](https://github.com/earendil-works/pi/tree/v1.10.0/packages/chord) still exposes `tuiSurface`, `startTerminalRuntime` and `startTerminal`. That makes a P4 client worth testing, not promised. [#8747](https://github.com/earendil-works/pi/issues/8747) asked about embedding Pi's existing TUI; bot closure tells us little about maintainer plans.

### Repeating the P4 trial

We built the tagged checkout offline after hydrating model data, using the matching published `@earendil-works/pi-env@1.10.0` daemon binaries. The local release built. Initial packaging, startup and daemon checks passed; the full release test run timed out. We separately verified start, status and stop. No cross-machine test yet.

From the local release output directory (see [upstream development instructions](https://github.com/earendil-works/pi/blob/v1.10.0/apps/p4/docs/developing.md)):

```sh
./p4 --pi trial          # open the printed owner link privately in a browser
./p4 status --pi trial
./p4 stop --pi trial
```

Use a disposable workspace. A separate instance isolates its stores, not its access to the host. Do not publish owner links or expose the worker directly to the network.

## Experiments we can run now

### 1. Can a terminal drive P4 without patching it?

Start a harmless task in the browser, close the page, reopen it and check the worker identity and transcript. Try two clients and observe whether both can issue prompts. Then trace the browser's session list, transcript and prompt submission through P4's plugin interfaces. Try a read-only terminal list first, then one prompt and reconnect. Check whether a supported plugin can use Chord's terminal surface without changing P4 itself.

**Continue if** the same worker survives, the client can restore state without replaying prompts, and exclusive control can be enforced server-side. **Stop if** this requires maintaining a second P4 fork or reproducing the browser's private internals. A new Chord UI is not necessarily the existing Pi TUI.

### 2. Separate project: keep execution on the host

For a baseline, run ordinary Pi in a persistent terminal multiplexer on a test host and reconnect over SSH. This preserves the actual TUI, but still requires SSH and does not by itself enforce exclusive interaction. Use it to judge what a new client buys us.

Compare [pi-remote](https://github.com/rowantran/pi-remote) and [pi-agent-host-protocol](https://github.com/toumorokoshi/pi-agent-host-protocol) before writing a gateway. Verify current code, licence and compatibility first. If needed, investigate `pi --mode rpc` or the SDK behind authenticated transport. RPC alone is neither a secure network service nor a native terminal renderer.

The worker owns storage; only one terminal may control it. Detach must not stop the worker. Test reconnect during a tool call, a pending extension dialog and a dropped response. Never resubmit a prompt merely because its acknowledgement was lost.

### 3. Separate project: bring history here, run tools locally

If local execution is essential, prioritise this experiment instead. Start with one trusted user, one server and two synthetic clients, not a picker redesign. Compare [pi-sync](https://pi.dev/packages/@narumitw/pi-sync) for portability, not as proof of exclusive ownership.

- Preserve session UUID, full entry tree and portable JSONL export. Test naming, compaction, branching and replacement, not just appends. A deliberate independent copy needs a new identity.
- Atomically grant one expiring lease per UUID. Validate token and increasing generation on renewal, release and mutation. Check expected revision and deduplicate retries. A stale owner cannot release a newer lease.
- Acknowledge only durable writes. If SQLite metadata and JSONL files are separate, test crash recovery between writes. A simpler prototype could transact entries and ownership together in SQLite and round-trip them through JSONL before deciding the permanent format.
- Try a private local cache only if lease loss can block new prompts and tools. Keep unacknowledged work for explicit recovery. Never silently fall back to local writing. Fencing cannot undo a shell command already running.
- Use loopback for the prototype; require authenticated encrypted transport before remote testing. Treat histories as secrets and remote execution as shell access.

**Pass criteria:** race two opens; exactly one wins. Kill the winner, reacquire after expiry and reject its old writes, renewals and releases. Retry an acknowledged append without duplication. Restart mid-write without losing acknowledged entries. Resume on B with the same branches and no credentials transferred. If an extension cannot enforce these rules, measure the required core changes before proceeding.

## Decision to revisit

Start with experiment 1 and the SSH baseline. If P4 cannot provide a terminal client cleanly, choose between experiments 2 and 3 based on where tools must run. Keep prototypes separate from Pi Max until one demonstrates safe handoff. No need to wait for an upstream roadmap or commit to a storage rewrite first.
