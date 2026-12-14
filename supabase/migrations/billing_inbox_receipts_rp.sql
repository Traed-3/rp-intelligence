-- Receipts are read from receipts.rp@gmail.com ("RP Receipts") from 12/14/26 (Trae: "receipts.rp can take the place of
-- const.rec - everything from const.rec is forwarded to receipts.rp"). The inbox key stays 'constructionreceipts'.
--
-- rfc_message_id: the email's own Message-ID (no angle brackets). The forwarded copy in receipts.rp has the same
--   Message-ID as the one already filed from const.receipt.rp but a different Gmail id, so the sync skips it by this.
-- source_mailbox: the Gmail address the row was read from. Gmail thread ids only mean something in that mailbox.

alter table public.billing_inbox_documents
  add column if not exists rfc_message_id text,
  add column if not exists source_mailbox text;

create index if not exists billing_inbox_documents_rfc_idx
  on public.billing_inbox_documents (company_id, rfc_message_id) where rfc_message_id is not null;

update public.billing_inbox_documents set source_mailbox = case inbox
    when 'constructionreceipts' then 'const.receipt.rp@gmail.com'
    when 'econstruction'        then 'econstruction.rp@gmail.com'
    when 'rpinvoicing'          then 'rpinvoicing@gmail.com'
    when 'maintenance'          then 'maintenance.rps@gmail.com'
  end
where source_mailbox is null;

-- Message-IDs from RPMail's index of the same mailbox (it holds every const.receipt.rp email back to January).
update public.billing_inbox_documents d
   set rfc_message_id = nullif(btrim(regexp_replace(btrim(m.msgid), '^<|>$', '', 'g')), '')
  from public.rpmail_messages m
  join public.rpmail_mailboxes b on b.id = m.mailbox_id
 where b.address = d.source_mailbox
   and m.gmail_id = d.gmail_message_id
   and d.rfc_message_id is null
   and m.msgid is not null;
