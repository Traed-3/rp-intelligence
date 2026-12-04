-- RPMail: a shared company mailbox sends under its own name, never the name of the person who pressed Send
-- (Trae, 12/3/26: "my name does not show up on any company use email IE econstruction, const.inv, const.rec, const.log").
-- Empty means the sender's own name is used (a person's own mailbox, and Trae's two Proton mailboxes).
alter table public.rpmail_mailboxes add column if not exists send_name text
  check (send_name is null or (length(send_name) between 1 and 60 and send_name !~ '[<>"\\]'));

-- The names these Gmail accounts already send under when mail is written in Gmail itself.
update public.rpmail_mailboxes set send_name = v.n from (values
  ('econstruction.rp@gmail.com', 'Rappahannock Construction Dept'),
  ('const.inv.rp@gmail.com', 'Construction Invoices'),
  ('const.receipt.rp@gmail.com', 'Construction Receipts'),
  ('const.log.rp@gmail.com', 'Construction Log')
) as v(a, n) where address = v.a and kind = 'shared' and send_name is null;
