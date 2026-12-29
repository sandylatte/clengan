---
status: accepted
---

# Bank messages are read on the device, never by the AI or a server

Captures come from bank notifications that a Shortcut on the owner's phone saves to a file, which Clengan reads when the owner taps to bring them in. Fixed rules in the app read the bank's wording, and a message they cannot read is shown to be filled in by hand. Reading email or sending the text to the AI would cover more banks with less work, but it would hand over a mailbox or every bank message, and those include one-time codes.

## Consequences

- Capture needs one tap, so it is not fully automatic.
- Each bank needs its own rules, and they break when the bank changes its wording.
- Messages that look like one-time codes are rejected. A message's text is deleted from Clengan once its capture is approved or discarded.
