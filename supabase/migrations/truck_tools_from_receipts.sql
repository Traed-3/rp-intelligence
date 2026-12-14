-- Truck Tools from emailed receipts (Trae, 12/14/26: "go back thru receipts.rp and create a list of tools purchased for
-- each truck - and I want a running list that everytime they purchase a tool it goes on the list and it can be seen").
--
-- lib/truck-tools.ts reads every receipt emailed to Construction Receipts (billing_inbox_documents, inbox
-- 'constructionreceipts'), picks out the lines that are tools, and files each one in asset_tool_items:
--   - on the truck the email names ("21.17 HDP O15 wire strippers")
--   - or, when no truck is named, with asset_id NULL and a suggested truck, waiting on /assets/tools for the
--     office to put it on a truck with one click.
-- Safe to re-run.

-- A tool can wait for a truck.
ALTER TABLE asset_tool_items ALTER COLUMN asset_id DROP NOT NULL;

ALTER TABLE asset_tool_items
  ADD COLUMN IF NOT EXISTS source_document_id uuid REFERENCES billing_inbox_documents ON DELETE SET NULL,
  -- which item on that receipt (and which truck when one receipt covers two), so a re-read never duplicates
  ADD COLUMN IF NOT EXISTS source_key text,
  -- how the truck was found: subject | receipt | expense | office | manual
  ADD COLUMN IF NOT EXISTS truck_source text,
  -- no truck named: the buyer's usual truck, offered on the "Needs a truck" list
  ADD COLUMN IF NOT EXISTS suggested_asset_id uuid REFERENCES assets ON DELETE SET NULL,
  -- the receipt line(s) as printed, e.g. "6N1 PLIERS - MKE 6-IN-1 COMBINATION PLIERS"
  ADD COLUMN IF NOT EXISTS receipt_text text;

CREATE UNIQUE INDEX IF NOT EXISTS asset_tool_items_source_uniq
  ON asset_tool_items (source_document_id, source_key) WHERE source_document_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS asset_tool_items_company_date_idx ON asset_tool_items (company_id, purchased_on DESC);
CREATE INDEX IF NOT EXISTS asset_tool_items_unassigned_idx ON asset_tool_items (company_id) WHERE asset_id IS NULL;

-- Which receipts the tool pass has already read.
ALTER TABLE billing_inbox_documents
  ADD COLUMN IF NOT EXISTS tools_scanned_at timestamptz,
  ADD COLUMN IF NOT EXISTS tools_scan jsonb;
CREATE INDEX IF NOT EXISTS billing_inbox_documents_tools_pending_idx
  ON billing_inbox_documents (received_at) WHERE tools_scanned_at IS NULL AND inbox = 'constructionreceipts';

-- More tool types, so the repeat-purchase watch compares like with like (two different "Hand tool (other)" are not a repeat).
INSERT INTO asset_tool_types (company_id, name, kind, repeat_window_months)
SELECT c.id, t.name, 'tool', t.months
FROM companies c
CROSS JOIN (VALUES
  ('Pliers',                       12),
  ('Screwdriver / nut driver',     12),
  ('Level',                        24),
  ('Impact driver / impact wrench', 36),
  ('Battery / charger (power tool)', 24),
  ('Work light',                   12),
  ('Bit / socket set',             24),
  ('Pry bar',                      36),
  ('Saw',                          36),
  ('Grinder',                      36),
  ('Caulk gun',                    12),
  ('Trowel / float',               12),
  ('Shovel / rake / digging bar',  24),
  ('Meter / tester',               36),
  ('Tool bag / box',               24),
  ('Wire stripper / crimper',      24),
  ('Pipe wrench',                  36),
  ('Clamp / vise',                 24),
  ('Scraper',                      12),
  ('Mallet',                       36)
) AS t(name, months)
ON CONFLICT (company_id, name) DO NOTHING;

-- Every 15 minutes, 3 minutes after the extract tick reads new receipts (billing_sync_pg_cron.sql).
select cron.unschedule(jobname) from cron.job where jobname = 'billing-sync-tools';
select cron.schedule('billing-sync-tools', '12,27,42,57 * * * *', $$select public.billing_sync_call('pass=tools&limit=12')$$);
