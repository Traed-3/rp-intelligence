-- RPMail: a designed signature ("signature card") beside the plain one: the kind Proton and Gmail build, with a logo,
-- columns, colours and script fonts (Trae, 11/30/26: "copy my work proton signature into rpmail", then "Yes, build it").
-- card_html is rebuilt by RPMail from a short list of safe tags and styles; its one picture is kept in card_logo
-- (base64, at most about 300 KB) and points at it as cid:rpcard-logo. card_text is its plain wording for the text copy.
alter table public.rpmail_signatures add column if not exists card_html text;
alter table public.rpmail_signatures add column if not exists card_text text;
alter table public.rpmail_signatures add column if not exists card_logo text;
alter table public.rpmail_signatures add column if not exists card_logo_type text;
alter table public.rpmail_signatures drop constraint if exists rpmail_signatures_card_size;
alter table public.rpmail_signatures add constraint rpmail_signatures_card_size check (
  (card_html is null or length(card_html) <= 30000) and (card_logo is null or length(card_logo) <= 420000)
  and (card_logo_type is null or card_logo_type in ('image/png', 'image/jpeg', 'image/gif')));
