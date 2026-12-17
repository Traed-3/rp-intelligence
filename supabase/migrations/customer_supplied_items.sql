-- Run this in Supabase → SQL Editor (safe to re-run: everything is IF NOT EXISTS / guarded).
-- Customer-supplied materials (Trae, 12/17/26: "a place in rpintel to log all materials supplied by customer -
-- specifically dispensers", under Inventory). Equipment the customer owns and ships to us or to the site
-- (7-Eleven / Sunoco dispensers, valances, card readers ...). It is NOT our stock: no cost, never in stock_on_hand.
-- One row per dispenser (each has its own serial #); bulk items (valances, hoses) can be one row with a quantity.

CREATE TABLE IF NOT EXISTS customer_supplied_items (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id       uuid NOT NULL REFERENCES companies ON DELETE CASCADE,
  batch_id         uuid,                 -- the rows logged together off one delivery / packing slip
  item_type        text NOT NULL DEFAULT 'dispenser'
                   CHECK (item_type IN ('dispenser','valance','hanging_hardware','payment','stp','atg','canopy','other')),
  description      text,                 -- free text, e.g. "3+0 blender", "LED valance kit"
  manufacturer     text,                 -- Gilbarco, Wayne, Bennett ...
  model            text,
  serial_number    text,
  quantity         integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  customer         text,                 -- brand / owner: 7-Eleven, Sunoco, Global ...
  site_number      text,
  site_id          uuid REFERENCES con_sites ON DELETE SET NULL,
  con_job_id       uuid REFERENCES con_jobs ON DELETE SET NULL,
  status           text NOT NULL DEFAULT 'at_rps'
                   CHECK (status IN ('expected','at_rps','at_site','installed','returned')),
  shipped_by       text,                 -- who brought it: M&M, Gilbarco, the customer
  reference        text,                 -- packing slip / BOL / order #
  expected_date    date,
  received_date    date,
  received_by      text,
  storage_location text,                 -- where it sits while it is ours to keep: Hill yard, shop ...
  condition        text NOT NULL DEFAULT 'good' CHECK (condition IN ('good','damaged')),
  damage_notes     text,
  delivered_date   date,
  delivered_by     text,
  installed_date   date,
  returned_date    date,
  notes            text,
  photos           jsonb NOT NULL DEFAULT '[]'::jsonb,   -- [{id, path, name, at, by}] in the construction-docs bucket
  created_by       uuid REFERENCES profiles ON DELETE SET NULL,
  created_by_name  text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_supplied_items_status_idx ON customer_supplied_items (company_id, status);
CREATE INDEX IF NOT EXISTS customer_supplied_items_site_idx   ON customer_supplied_items (company_id, site_number);
CREATE INDEX IF NOT EXISTS customer_supplied_items_job_idx    ON customer_supplied_items (con_job_id);
CREATE INDEX IF NOT EXISTS customer_supplied_items_batch_idx  ON customer_supplied_items (batch_id);
CREATE INDEX IF NOT EXISTS customer_supplied_items_serial_idx ON customer_supplied_items (company_id, lower(serial_number));
DROP TRIGGER IF EXISTS customer_supplied_items_updated_at ON customer_supplied_items;
CREATE TRIGGER customer_supplied_items_updated_at BEFORE UPDATE ON customer_supplied_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
ALTER TABLE customer_supplied_items ENABLE ROW LEVEL SECURITY;   -- read and written only through the server (service role)

-- Who did what to each item: logged, moved to the site, installed, edited.
CREATE TABLE IF NOT EXISTS customer_supplied_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies ON DELETE CASCADE,
  item_id     uuid NOT NULL REFERENCES customer_supplied_items ON DELETE CASCADE,
  action      text NOT NULL,       -- logged | status | edited | photo
  detail      text,
  by_id       uuid REFERENCES profiles ON DELETE SET NULL,
  by_name     text,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_supplied_events_item_idx ON customer_supplied_events (item_id, at DESC);
ALTER TABLE customer_supplied_events ENABLE ROW LEVEL SECURITY;
