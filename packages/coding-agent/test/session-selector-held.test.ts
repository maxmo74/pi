import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setKeybindings } from "@earendil-works/pi-tui";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { KeybindingsManager } from "../src/core/keybindings.ts";
import type { SessionInfo } from "../src/core/session-manager.ts";
import { SessionSelectorComponent } from "../src/modes/interactive/components/session-selector.ts";
import { initTheme } from "../src/modes/interactive/theme/theme.ts";

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

// Paths no other test uses and nothing on disk can match, so canonicalising them returns them
// unchanged and the record below can name them directly.
const HELD = "/pi-held-test/session.jsonl";
const FREE = "/pi-held-test/other.jsonl";

// Ownership records live in a per-uid directory resolved when the module is first imported, so this
// test cannot redirect it the way the gate test does for a child process. The paths above keep the
// record meaningless to everything except these assertions, and it is removed afterwards.
const ownersDir = join(tmpdir(), `pi-session-owners-${process.getuid!()}`);
const record = join(ownersDir, "1.json");

// `start: null` asks for liveness from the PID alone. PID 1 is alive on every supported platform and
// is never this process, so the record reads as a live holder without spawning anything.
function hold(sessions: string[]): void {
	writeFileSync(record, JSON.stringify({ start: null, sessions }));
}

function session(path: string): SessionInfo {
	return {
		path,
		cwd: "/somewhere",
		id: path,
		created: new Date(),
		modified: new Date(),
		messageCount: 1,
		firstMessage: `session at ${path}`,
		allMessagesText: "hello",
	};
}

function picker(onSelect: (sessionPath: string) => void = () => {}): SessionSelectorComponent {
	return new SessionSelectorComponent(
		async () => [session(HELD), session(FREE)],
		async () => [],
		onSelect,
		() => {},
		() => {},
		() => {},
	);
}

describe("session picker marks sessions held elsewhere", () => {
	beforeAll(() => {
		initTheme("dark");
		mkdirSync(ownersDir, { recursive: true, mode: 0o700 });
	});

	beforeEach(() => {
		setKeybindings(new KeybindingsManager());
		rmSync(record, { force: true });
	});

	afterAll(() => rmSync(record, { force: true }));

	it("marks only the held session, and names the process holding it", async () => {
		const component = picker();
		await flush();
		expect(component.render(140).join("\n")).not.toContain("🔒");

		hold([HELD]);
		const rendered = component.render(140).join("\n");
		expect(rendered).toContain("🔒1");
		expect(rendered.match(/🔒/g)).toHaveLength(1);
	});

	it("re-scans on every render, so a holder that releases stops being marked", async () => {
		hold([HELD]);
		const component = picker();
		await flush();
		expect(component.render(140).join("\n")).toContain("🔒1");

		hold([]);
		expect(component.render(140).join("\n")).not.toContain("🔒");
	});

	it("marks a row the operator can still open, because the marker states a fact and not a block", async () => {
		hold([HELD]);
		const select = vi.fn();
		const component = picker(select);
		await flush();
		expect(component.render(140).join("\n")).toContain("🔒1");
		// Choosing a marked row still selects it: PI_ALLOW_SHARED_SESSION exists, and reading what another
		// shell is doing is legitimate. The refusal after the choice is the authority, not this marker,
		// so the marker must never become the thing that stops an open on its own.
		component.handleInput("\r");
		await flush();
		expect(select).toHaveBeenCalledExactlyOnceWith(HELD);
	});
});
