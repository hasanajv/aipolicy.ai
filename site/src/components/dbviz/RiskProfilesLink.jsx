// The link from the AI Safety & Risk Observatory to its risk profiles (Phase 8 A2): shown only while the feature is on
// (a profile passed its link check) and the API lists at least one live profile.
import { useJson } from './lib.js';
import { on as featureOn } from '../../lib/features.js';
import N from '../../content/in-numbers.json';

export default function RiskProfilesLink() {
  const live = featureOn('riskProfiles');
  const { data } = useJson(live ? '/v1/risk-profiles' : null);
  if (!live || !data?.items?.length) return null;
  return <p class="dv-sub" style="margin-top:28px"><a href="/observatories/safety-risk/risks/"><strong>{N.risk.linkFromObservatory} →</strong></a></p>;
}
