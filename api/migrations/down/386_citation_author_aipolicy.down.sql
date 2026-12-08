-- Reverses 386: the citation author back to "aipolicy", and the descriptor back after the edition for the databases
-- that carried it. The licences set by 386 (only where none was set) stay: a licence is never withdrawn from published data.
UPDATE ds_datasets SET citation = 'aipolicy (' || substr(citation, 11), updated_at = now(), updated_by = 'migration 386 down'
 WHERE citation LIKE 'AIPolicy (%';
UPDATE ds_datasets SET citation = replace(citation, '{edition}. https://', '{edition}. A Swiss-based research project. https://')
 WHERE id IN ('accountability', 'algorithm-register', 'enforcement', 'evaluations', 'governance-implementation', 'impact-assessments',
              'incident-map', 'law-and-standards', 'procurement', 'standards-implementation')
   AND citation NOT LIKE '%Swiss-based%';
