-- Crew Board initials (Trae, 12/11/26): con_contacts.initials are the initials each person signs their truck log with
-- ("12/11/26 DML"). The shorter ones the Master Schedule uses ("DL") are kept here so those rows still find the person.
alter table con_contacts add column if not exists alt_initials text[] not null default '{}';
