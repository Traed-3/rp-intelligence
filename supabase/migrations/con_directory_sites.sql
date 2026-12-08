-- Reference list of stores in the service area (from the 7-Eleven store directory).
-- Site Lookup reads it as a fallback so any store can be found by number or address,
-- without adding thousands of rows to con_sites (job forms, contacts sync).
CREATE TABLE IF NOT EXISTS con_directory_sites (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies ON DELETE CASCADE,
  site_number text NOT NULL,
  brand       text,
  alt_number  text,
  owner       text,
  address     text,
  city        text,
  county      text,
  state       text,
  zip         text,
  phone       text,
  has_fuel    boolean,
  gas_brand   text,
  lat         double precision,
  lng         double precision,
  source      text,
  created_at  timestamptz DEFAULT now(),
  UNIQUE (company_id, site_number)
);
ALTER TABLE con_directory_sites ENABLE ROW LEVEL SECURITY;
