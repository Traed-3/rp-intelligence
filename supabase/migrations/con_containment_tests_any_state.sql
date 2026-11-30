-- Hydro tests are no longer limited to MD / VA / WV: Maryland prints on the MDE form, every other state on the RPS hydro form.
-- `state` holds the site's two-letter state ('XX' = not known, RPS form picked by hand).
ALTER TABLE con_containment_tests DROP CONSTRAINT IF EXISTS con_containment_tests_state_check;
ALTER TABLE con_containment_tests ADD CONSTRAINT con_containment_tests_state_check CHECK (state ~ '^[A-Z]{2}$');
