-- Fixes from the audit of the two new databases (18 November 2026). Nothing in 034–036 is edited.

-- At most ONE run waiting or running per database. "Run now" pressed twice at the same moment used to queue two runs
-- (check, then insert). Rows left over from that are closed first, the oldest one is kept, so the index can be built.
UPDATE im_runs SET status = 'failed', finished_at = coalesce(finished_at, now()), error = coalesce(error, 'closed by migration 037: another run was already waiting')
  WHERE status IN ('queued','running') AND id <> (SELECT min(id) FROM im_runs WHERE status IN ('queued','running'));
CREATE UNIQUE INDEX IF NOT EXISTS im_runs_open_idx ON im_runs ((true)) WHERE status IN ('queued','running');

UPDATE algo_runs SET status = 'failed', finished_at = coalesce(finished_at, now()), error = coalesce(error, 'closed by migration 037: another run was already waiting')
  WHERE status IN ('queued','running') AND id <> (SELECT min(id) FROM algo_runs WHERE status IN ('queued','running'));
CREATE UNIQUE INDEX IF NOT EXISTS algo_runs_open_idx ON algo_runs ((true)) WHERE status IN ('queued','running');

-- A source address of a case is a web address. The application already refuses anything else; the database now does
-- too. NOT VALID: rows that are already there are not re-examined (the import validated them), new rows are.
ALTER TABLE im_sources DROP CONSTRAINT IF EXISTS im_sources_url_http;
ALTER TABLE im_sources ADD CONSTRAINT im_sources_url_http CHECK (url ~* '^https?://') NOT VALID;

-- ---------------------------------------------------------------- accent-insensitive search (both databases)
-- "sao paulo" must find "São Paulo", "quebec" must find "Québec". One function folds a text for comparison: accented
-- Latin letters become their base letter, ß/æ/œ/þ are spelled out, everything is lower-cased. It is plain SQL
-- (translate), so it works the same in PostgreSQL and in PGlite and needs no extension. Both sides of every search
-- comparison go through it. Letters it does not know are left as they are, so other scripts search as before.
CREATE OR REPLACE FUNCTION aip_fold(t text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $fold$
  SELECT lower(translate(replace(replace(replace(replace(replace(replace(replace(replace(t, 'ß', 'ss'), 'æ', 'ae'), 'Æ', 'ae'), 'œ', 'oe'), 'Œ', 'oe'), 'þ', 'th'), 'Þ', 'th'), 'ẞ', 'ss'),
    'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöùúûüýÿĀāĂăĄąĆćĈĉĊċČčĎďĒēĔĕĖėĘęĚěĜĝĞğĠġĢģĤĥĨĩĪīĬĭĮįİĴĵĶķĹĺĻļĽľŃńŅņŇňŌōŎŏŐőŔŕŖŗŘřŚśŜŝŞşŠšŢţŤťŨũŪūŬŭŮůŰűŲųŴŵŶŷŸŹźŻżŽžſƠơƯưǍǎǏǐǑǒǓǔǕǖǗǘǙǚǛǜǞǟǠǡǦǧǨǩǪǫǬǭǰǴǵǸǹǺǻȀȁȂȃȄȅȆȇȈȉȊȋȌȍȎȏȐȑȒȓȔȕȖȗȘșȚțȞȟȦȧȨȩȪȫȬȭȮȯȰȱȲȳḀḁḂḃḄḅḆḇḈḉḊḋḌḍḎḏḐḑḒḓḔḕḖḗḘḙḚḛḜḝḞḟḠḡḢḣḤḥḦḧḨḩḪḫḬḭḮḯḰḱḲḳḴḵḶḷḸḹḺḻḼḽḾḿṀṁṂṃṄṅṆṇṈṉṊṋṌṍṎṏṐṑṒṓṔṕṖṗṘṙṚṛṜṝṞṟṠṡṢṣṤṥṦṧṨṩṪṫṬṭṮṯṰṱṲṳṴṵṶṷṸṹṺṻṼṽṾṿẀẁẂẃẄẅẆẇẈẉẊẋẌẍẎẏẐẑẒẓẔẕẖẗẘẙẛẠạẢảẤấẦầẨẩẪẫẬậẮắẰằẲẳẴẵẶặẸẹẺẻẼẽẾếỀềỂểỄễỆệỈỉỊịỌọỎỏỐốỒồỔổỖỗỘộỚớỜờỞởỠỡỢợỤụỦủỨứỪừỬửỮữỰựỲỳỴỵỶỷỸỹøØđĐłŁıðÐħĦŧŦ',
    'aaaaaaceeeeiiiinooooouuuuyaaaaaaceeeeiiiinooooouuuuyyaaaaaaccccccccddeeeeeeeeeegggggggghhiiiiiiiiijjkkllllllnnnnnnoooooorrrrrrssssssssttttuuuuuuuuuuuuwwyyyzzzzzzsoouuaaiioouuuuuuuuuuaaaaggkkoooojggnnaaaaaaeeeeiiiioooorrrruuuusstthhaaeeooooooooyyaabbbbbbccddddddddddeeeeeeeeeeffgghhhhhhhhhhiiiikkkkkkllllllllmmmmmmnnnnnnnnoooooooopppprrrrrrrrssssssssssttttttttuuuuuuuuuuvvvvwwwwwwwwwwxxxxyyzzzzzzhtwysaaaaaaaaaaaaaaaaaaaaaaaaeeeeeeeeeeeeeeeeiiiioooooooooooooooooooooooouuuuuuuuuuuuuuyyyyyyyyooddlliddhhtt'))
$fold$;

-- The word index again, over the folded text (the same fields and weights as the column "search").
ALTER TABLE algo_systems ADD COLUMN IF NOT EXISTS search_fold tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', aip_fold(coalesce(name_original,'') || ' ' || coalesce(name_en,''))), 'A') ||
    setweight(to_tsvector('simple', aip_fold(coalesce(public_body,'') || ' ' || coalesce(subnational_unit,'') || ' ' || coalesce(developer,''))), 'B') ||
    setweight(to_tsvector('simple', aip_fold(left(coalesce(description_original,''), 6000))), 'C')) STORED;
CREATE INDEX IF NOT EXISTS algo_systems_search_fold_idx ON algo_systems USING gin (search_fold);
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS search_fold tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', aip_fold(coalesce(title,'') || ' ' || coalesce(case_name,'') || ' ' || coalesce(system_name,''))), 'A') ||
    setweight(to_tsvector('simple', aip_fold(coalesce(deployer,'') || ' ' || coalesce(developer,'') || ' ' || coalesce(place,''))), 'B') ||
    setweight(to_tsvector('simple', aip_fold(coalesce(summary,'') || ' ' || coalesce(what_the_system_did,'') || ' ' || coalesce(outcome,''))), 'C')) STORED;
CREATE INDEX IF NOT EXISTS im_cases_search_fold_idx ON im_cases USING gin (search_fold);

-- "In use since" of a register entry is the source's own wording. For sorting, the leading year or ISO date in it
-- (1900 to 2100) as a full date text: '2021' -> '2021-01-01', '2021-03' -> '2021-03-01'. Anything else is NULL and
-- sorts last in both directions.
ALTER TABLE algo_systems ADD COLUMN IF NOT EXISTS start_sort text GENERATED ALWAYS AS (
    rpad(substring(start_date from '^(?:19|20)[0-9]{2}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12][0-9]|3[01]))?)?'), 10, '-01')) STORED;

-- The public list of changes of the Incident Map: a case the IMPORT published (the preview flags; the first load of a
-- database) is part of the baseline, not news. Such "added" lines are marked and left out of /changes by default,
-- as the register's baseline writes no changes. A case a person publishes later is "added" as before.
ALTER TABLE im_changes ADD COLUMN IF NOT EXISTS baseline boolean NOT NULL DEFAULT false;
UPDATE im_changes SET baseline = true WHERE change = 'added' AND created_by = 'import (preview)' AND NOT baseline;
