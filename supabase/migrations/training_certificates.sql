-- Training certificates (Trae, 12/11/26: "when an employee complete the training video I would like a little
-- certification made and sent to econstruction"). When a training record becomes complete (signed, and the hands-on
-- evaluation passed where the course has one) the app draws a one-page certificate PDF and emails it to the
-- Construction Department mailbox (lib/training-certificate*.ts). The PDF is drawn from the record every time, so
-- nothing is stored in a bucket; these columns only say whether, when and where it was sent.
alter table public.training_records
  add column if not exists certificate_claimed_at timestamptz,   -- a sender has it (two triggers never both send)
  add column if not exists certificate_sent_at    timestamptz,
  add column if not exists certificate_sent_to    text[],
  add column if not exists certificate_email_id   text,          -- Resend id
  add column if not exists certificate_error      text;          -- last failed attempt, cleared once it goes

-- Daily catch-up (lib/training-certificate-send.ts sendPendingCertificates) looks for completed records not sent yet.
create index if not exists training_records_cert_pending_idx on public.training_records (company_id)
  where signed_at is not null and certificate_sent_at is null;
