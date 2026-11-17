-- AI Incident Map: the hold list. A case can be held for an editorial decision (from the researchers' hold list at
-- import, or by an editor). A held case is never published by an import flag; in the admin panel it shows
-- "Held for editorial decision: <reason>" and only an admin can publish it while the hold stands. Internal: never public.
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS hold_reason text;
