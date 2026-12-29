---
status: accepted
---

# The AI key stays on the owner's device

Chat calls the AI straight from the app, using a key the owner types into Settings. Anthropic advises keeping keys on a server, but for one person that means running a server with its own sign-in, which is more to secure than it saves. The key is never in the site's code, never exported and never synced, and it is used only for Clengan, with a $5 monthly limit and automatic top-up off.

## Consequences

- Every site at the same web address shares the browser's storage, so any page published under `sandylatte.github.io` could read the key. The limit caps the damage.
- Chat stays off for everyone who has not entered a key of their own.
- Opening chat to other people, or needing a server for captures, reopens this decision.
