import { findMatchingProviders } from "./provider-matching.ts";

/**
 * What this fork will not sign in to, and why.
 *
 * Upstream owns the providers it registers and the login flow that drives them; this file owns the fork's own limits,
 * so a merge never has to reconcile an inline `if` buried in either. Add an entry here and both `/login` and
 * `pi auth login` refuse it with the same text.
 */
const REFUSED_LOGINS: ReadonlyMap<string, string> = new Map([
	[
		"google-ai-ultra",
		[
			"Google AI Ultra sign-in is disabled in this fork.",
			"",
			"It signs in with pi's own Google OAuth client, which Google approved for pi alone: a fork that routes",
			"sign-ins through it spends pi's quota and pi's standing with Google, not its own. Upstream asks every",
			"fork to register its own client.",
			"",
			`Install official pi (@earendil-works/pi-coding-agent) to use this plan, or register a Google OAuth`,
			"client of your own. See FORK.md.",
		].join("\n"),
	],
]);

/** The refusal for a provider ref, or undefined when this fork signs in to it normally. */
export function refusedLoginFor<T extends { id: string; name: string }>(
	providers: readonly T[],
	providerRef: string | undefined,
): string | undefined {
	if (providerRef === undefined) return undefined;
	for (const provider of findMatchingProviders(providers, providerRef)) {
		const refusal = REFUSED_LOGINS.get(provider.id);
		if (refusal !== undefined) return refusal;
	}
	return undefined;
}

/** The refusal for a provider already resolved by id, as the login selectors hand it over. */
export function refusedLoginForId(providerId: string): string | undefined {
	return REFUSED_LOGINS.get(providerId);
}
