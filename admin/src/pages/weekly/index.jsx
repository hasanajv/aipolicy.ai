// AIPolicy Weekly newsletter centre: #/newsletter[/<part or edition id>]
import WeeklyOverview from './Overview.jsx';
import Workspace from './Workspace.jsx';
import ResearchOutputs from './Research.jsx';
import { WeeklySettings, Deliverability } from './Settings.jsx';
import Newsletter from '../Newsletter.jsx';

export default function WeeklyArea({ sub, me }) {
  if (sub && /^[0-9a-f-]{36}$/i.test(sub)) return <Workspace key={sub} id={sub} me={me} />;
  switch (sub) {
    // Subscribers' addresses are their own area (M6.6): the read-only reviewer reads editions, not addresses.
    case 'subscribers': return me.areas.includes('subscribers') ? <Newsletter me={me} />
      : <div class="card card__pad"><h1 style="font-size:20px; margin-bottom:6px">Not part of your role</h1><p class="muted" style="margin:0">Subscribers’ addresses are limited to Editors and Administrators.</p></div>;
    case 'research': return <ResearchOutputs me={me} />;
    case 'settings': return <WeeklySettings me={me} />;
    case 'deliverability': return <Deliverability />;
    default: return <WeeklyOverview me={me} />;
  }
}
