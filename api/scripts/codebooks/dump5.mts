import { writeFileSync } from 'node:fs';
const x = await import('/home/user/aipolicy.ai/design_handoff_aipolicy_site/api/src/modules/observatories/taxonomy.ts');
writeFileSync(process.argv[2]+'/topics.json', JSON.stringify({TAXONOMY_VERSION: x.TAXONOMY_VERSION, TOPICS: x.TOPICS, RISK_EVIDENCE: x.RISK_EVIDENCE}, null, 1));
process.exit(0);
