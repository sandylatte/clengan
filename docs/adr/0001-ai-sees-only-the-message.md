---
status: accepted
---

# The AI sees only the message, its photo, and account and category names

Chat needs an outside AI (Claude) to read casual text and receipts, which ends the promise that nothing ever leaves the device. We limit what is sent to the message, its photo, the person's account and category names, and the unsaved drafts chat made, so a correction can refer to any of them. Balances and past transactions are never sent, the feature is off until turned on, a photo is discarded once its drafts are saved or discarded, and the photo and chat are cleared when the app closes. Unsaved drafts stay on the device until saved or discarded, because phones close apps in the background. Long numbers in text, such as card and account numbers, are hidden before sending.

## Consequences

- Chat cannot answer "how much did I spend on food?" without reopening this decision. The dashboard answers it.
- A photo cannot be masked reliably, so the app reminds the person to cover or crop card numbers instead.
- Captures are never sent, even while they wait beside chat's drafts.
- A receipt's photo is sent a second time only when a correction cannot be made without it, such as splitting it by item.
- `privacy.html` lists exactly this. Change them together.
