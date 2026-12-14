-- Shop and service receipts from receipts.rp (inbox 'rpreceipts', Trae 12/14/26: "Yes, pull them in") are filed only for
-- Expenses & Receipts. Status 'expense' keeps them out of the Receive queue's tabs and its "new" counts.
alter table public.billing_inbox_documents drop constraint if exists billing_inbox_documents_status_check;
alter table public.billing_inbox_documents add constraint billing_inbox_documents_status_check
  check (status in ('new', 'received', 'cost_updated', 'dismissed', 'linked', 'expense'));
