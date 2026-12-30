import { describe, expect, it } from "vitest";
import { refusedLoginFor, refusedLoginForId } from "../src/core/fork-provider-policy.ts";

const providers = [
	{ id: "google-ai-ultra", name: "Google AI Ultra plan" },
	{ id: "radius", name: "Radius" },
];

describe("fork provider policy", () => {
	it("refuses the sign-in that would spend pi's Google OAuth client", () => {
		const refusal = refusedLoginFor(providers, "google-ai-ultra");
		expect(refusal).toBeDefined();
		// The message has to say why and what to do instead, or a fork user reads it as a broken build.
		expect(refusal).toContain("pi's own Google OAuth client");
		expect(refusal).toContain("@earendil-works/pi-coding-agent");
	});

	it("refuses the provider by display name and ignores case and padding, as the CLI resolves refs", () => {
		expect(refusedLoginFor(providers, " Google AI Ultra Plan ")).toBeDefined();
		expect(refusedLoginForId("google-ai-ultra")).toBeDefined();
	});

	it("leaves every other provider alone", () => {
		expect(refusedLoginFor(providers, "radius")).toBeUndefined();
		expect(refusedLoginFor(providers, "unknown-provider")).toBeUndefined();
		expect(refusedLoginFor(providers, undefined)).toBeUndefined();
		expect(refusedLoginForId("radius")).toBeUndefined();
	});

	it("keys the refusal to the provider id, not to its display name", () => {
		// A rename upstream cannot silently re-enable the sign-in: the id still matches.
		expect(
			refusedLoginFor([{ id: "google-ai-ultra", name: "Renamed By Upstream" }], "renamed by upstream"),
		).toBeDefined();
		// And a different provider reusing the old label is not refused.
		expect(
			refusedLoginFor([{ id: "some-other-provider", name: "Google AI Ultra plan" }], "google-ai-ultra"),
		).toBeUndefined();
	});
});
