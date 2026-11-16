// /.well-known/apple-app-site-association and /.well-known/assetlinks.json: Apple and Google check these before
// they let aipolicy.ai links open in the installed app. Written only once the ids are set in content/app-promo.json.
import { appleAssociation, androidAssetLinks } from '../../lib/app-links.js';

export function getStaticPaths() {
  const files = [];
  const apple = appleAssociation();
  const android = androidAssetLinks();
  if (apple) files.push({ params: { file: 'apple-app-site-association' }, props: { body: apple } });
  if (android) files.push({ params: { file: 'assetlinks.json' }, props: { body: android } });
  return files;
}
export const GET = ({ props }) => new Response(JSON.stringify(props.body), { headers: { 'Content-Type': 'application/json' } });
