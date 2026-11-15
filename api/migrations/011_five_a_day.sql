-- AI Policy News: at most 5 stories a day (the strongest, no repeats); publisher photos first.
UPDATE settings SET value = '{"min": 5, "max": 5}' WHERE key = 'news.edition' AND value IN ('{"min": 10, "max": 12}'::jsonb, '{"min": 8, "max": 12}'::jsonb);
