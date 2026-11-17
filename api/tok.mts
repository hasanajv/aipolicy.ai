import { loadConfig } from '/home/user/aipolicy.ai/design_handoff_aipolicy_site/api/src/config.ts';
import { unsubscribeToken } from '/home/user/aipolicy.ai/design_handoff_aipolicy_site/api/src/routes/subscriptions.ts';
console.log(unsubscribeToken(loadConfig().hashSecret, process.argv[2]!));
