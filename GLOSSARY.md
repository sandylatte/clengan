# Clengan

A personal money tracker: what was spent, earned and moved between a person's own accounts, kept on their own device.

## Language

**Draft**:
A transaction that is filled in but not yet saved. It counts toward nothing until the person saves it.
_Avoid_: Card (already means a dashboard panel, and a bank card), suggestion, proposal

**Type**:
Whether an expense is Fixed or Flexible, which decides the budget it counts against. Every expense has its own; its category does not decide it.
_Avoid_: Bucket (code only), kind (expense, income or transfer)

**Chat**:
The place where a person describes spending in their own words, with or without a photo, and gets drafts back. It records; it does not answer questions about past spending.
_Avoid_: Assistant, bot

**Capture**:
A draft made from a bank or wallet message without the person typing anything.
_Avoid_: Auto-record, import (an import is a spreadsheet the person chose)

**To review**:
The list where captures wait until the person approves or discards them.
_Avoid_: Inbox, pending, queue
