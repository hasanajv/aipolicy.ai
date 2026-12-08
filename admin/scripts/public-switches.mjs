// The public switches of the website and the app (site/src/content/features.json and its "onWhenData" files), read at
// BUILD time for the demo build only, so the admin preview shows the real on/off state of each public feature (no sample
// value). Same rules as GET /admin/api/dashboard/platform (api/src/admin/today.ts publicSwitches); keep the two in step.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const CONTENT = fileURLToPath(new URL('../../site/src/content/', import.meta.url));
const WHY_OFF = {
  ai: 'AI is off (it stays off until you say "switch AI on")', payments: 'payments are not set up yet', email: 'e-mail sending is not set up yet',
  subscriptions: 'payments are not set up yet', registryOperator: 'no one is named yet to run the Bias Registry intake', hosting: 'the live website is not hosted yet',
  alertsOperator: 'no one is named yet to run e-mail alerts', reviewMethod: 'no review method is approved yet', responsiblePerson: 'no responsible person is named yet',
  ethicsApproval: 'no study has an ethics approval yet', launchedStudy: 'no study is launched yet', firstReport: 'no research report is published yet', firstCoverage: 'no press coverage is recorded yet',
};
export function publicSwitches(dir = CONTENT) {
  let f;
  try { f = JSON.parse(fs.readFileSync(dir + 'features.json', 'utf8')); } catch { return null; }
  return Object.entries(f.features ?? {}).map(([key, v]) => {
    let on = !!v.on, why = null;
    if (v.onWhenData) {
      let n = 0;
      try { const d = JSON.parse(fs.readFileSync(dir + v.onWhenData.file, 'utf8')); const l = d?.[v.onWhenData.list]; n = Array.isArray(l) ? l.length : 0; } catch { n = 0; }
      on = n > 0;
      if (!on) why = key === 'pressCoverage' ? 'shown by itself once press coverage of aipolicy is recorded' : 'shown by itself once its records meet the bar for publication; not met yet';
    } else if (!on) {
      const needs = Array.isArray(v.needs) ? v.needs : [];
      why = needs.length ? [...new Set(needs.map((x) => WHY_OFF[x] ?? x))].join('; ') : 'switched off by your decision';
    }
    return { key, label: String(v.label ?? key), on, why, routes: Array.isArray(v.routes) ? v.routes.slice(0, 3) : [] };
  });
}
