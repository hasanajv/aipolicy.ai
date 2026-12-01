// Commerce (aipolicy 2.0 Phase 6; docs/COMMERCE.md): #/commerce[/<part>[/<id>]]. Finance Administrators and the Super
// Administrator only (the `commerce` area). Prices, publishing, trials, the grace period and premium API endpoints are
// the owner's decisions (commerce:publish). Live data from /admin/api/commerce/*; the demo build shows labelled samples.
import Revenue from './Revenue.jsx';
import Catalogue from './Catalogue.jsx';
import Subscriptions from './Subscriptions.jsx';
import Customers from './Customers.jsx';
import Licences from './Licences.jsx';
import Invoices from './Invoices.jsx';
import ApiKeys from './ApiKeys.jsx';

export default function CommerceArea({ sub, item, me }) {
  const id = item ? decodeURIComponent(item) : null;
  const owner = (me.capabilities ?? []).includes('commerce:publish');
  switch (sub) {
    case 'catalogue': return <Catalogue key={id ?? 'list'} id={id} owner={owner} />;
    case 'subscriptions': return <Subscriptions key={id ?? 'list'} id={id} />;
    case 'customers': return <Customers key={id ?? 'list'} id={id} />;
    case 'licences': return <Licences key={id ?? 'list'} id={id} owner={owner} />;
    case 'invoices': return <Invoices key={id ?? 'list'} id={id} />;
    case 'api-keys': return <ApiKeys />;
    default: return <Revenue owner={owner} />;
  }
}
