import assert from "node:assert";
import { describe, it } from "node:test";
import { Box } from "../src/components/box.ts";
import { Markdown } from "../src/components/markdown.ts";
import { Text } from "../src/components/text.ts";
import { stripTerminalSequences } from "../src/utils.ts";
import { defaultMarkdownTheme } from "./test-themes.ts";

/**
 * A row with no background behind it is padded out to the terminal width with nothing but spaces,
 * and a mouse selection over it copies all of them: copied chat text arrived with a run of trailing
 * whitespace and a right-hand margin, which is what this fork removes (upstream pi#11740, closed
 * by the new-contributor auto-close bot without review).
 *
 * Rows that do carry a background must keep their fill, or the background goes ragged, and the
 * component's own content must survive untouched. Both renderers emit `\x1b[2K` before rewriting a
 * row, so a short row cannot leave the previous frame behind.
 */
describe("uncoloured rows carry no padding a selection can copy", () => {
	it("Text stops after its left margin and content", () => {
		const lines = new Text("hello", 1, 0).render(80);
		assert.deepStrictEqual(
			lines.map((line) => stripTerminalSequences(line)),
			[" hello"],
		);
	});

	it("Text leaves the blank rows above and below empty", () => {
		const lines = new Text("hello", 1, 1).render(80);
		assert.deepStrictEqual(
			lines.map((line) => stripTerminalSequences(line)),
			["", " hello", ""],
		);
	});

	it("Markdown stops after its left margin and content", () => {
		const lines = new Markdown("hello", 1, 0, defaultMarkdownTheme).render(80);
		for (const line of lines) {
			assert.ok(
				!/[^\x1b[\d; m]\s+$/.test(stripTerminalSequences(line)) || stripTerminalSequences(line) === "",
				`unexpected trailing padding: ${JSON.stringify(line)}`,
			);
		}
		assert.ok(
			lines.some((line) => stripTerminalSequences(line) === " hello"),
			`expected the rendered text, got ${JSON.stringify(lines)}`,
		);
	});

	it("Box adds no filler behind an unbackgrounded child", () => {
		const box = new Box(1, 0);
		box.addChild(new Text("hello", 0, 0));
		const lines = box.render(80);
		assert.deepStrictEqual(
			lines.map((line) => stripTerminalSequences(line)),
			[" hello"],
		);
	});

	it("a line keeps the whitespace it authored", () => {
		// The pi logo asset ends its rows with a space of its own; that is content, not padding.
		const lines = new Text("hello ", 1, 0).render(80);
		assert.deepStrictEqual(
			lines.map((line) => stripTerminalSequences(line)),
			[" hello "],
		);
	});

	it("a background still fills the whole row", () => {
		const bg = (text: string) => `\x1b[48;5;67m${text}\x1b[0m`;
		const lines = new Text("hi", 1, 0, bg).render(20);
		assert.strictEqual(stripTerminalSequences(lines[0]!).length, 20);
	});

	it("a blank line copies as nothing, not as a margin", () => {
		// Two paragraphs separated by a blank row: the blank row must not carry the left margin,
		// or every copied transcript arrives with a line holding a single space.
		const lines = new Markdown("first\n\nsecond", 1, 0, defaultMarkdownTheme).render(80);
		const rendered = lines.map((line) => stripTerminalSequences(line));
		assert.ok(rendered.includes(""), `expected an empty separator row, got ${JSON.stringify(rendered)} `);
		for (const line of rendered) {
			assert.ok(!line.endsWith(" ") || line.trim() !== "", `row ends in a space: ${JSON.stringify(line)}`);
		}
	});
});
