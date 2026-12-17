-- Tank charts whose file is not a picture of the chart (2026-12-17).
--
-- Some files in the library are printed emails: the chart came in as an attachment and the printout turned it into
-- lines of typed numbers ("DIPSTICK READING GALLONS 0-1/8" 5 8-1/2" 587 ..."). The table read off them is fine, but
-- the file is useless to look at. For those the chart page shows the printable chart sheet made from the table
-- instead of the file. Everything else keeps showing its own file.
alter table public.tank_charts add column if not exists file_is_chart boolean not null default true;
