/**
 * Proof of who is asking. Build it only from an authenticated session, or from a
 * stored job record inside a worker. Never from a request body or event payload.
 */
export type OwnerContext = { readonly ownerId: string };
