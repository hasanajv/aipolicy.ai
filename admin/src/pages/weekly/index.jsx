// AIPolicy Weekly newsletter centre: #/newsletter[/<part or edition id>]
import WeeklyOverview from './Overview.jsx';
import Workspace from './Workspace.jsx';
import ResearchOutputs from './Research.jsx';
import { WeeklySettings, Deliverability } from './Settings.jsx';
import Newsletter from '../Newsletter.jsx';

export default function WeeklyArea({ sub, me }) {
  if (sub && /^[0-9a-f-]{36}$/i.test(sub)) return <Workspace key={sub} id={sub} me={me} />;
  switch (sub) {
    case 'subscribers': return <Newsletter me={me} />;
    case 'research': return <ResearchOutputs me={me} />;
    case 'settings': return <WeeklySettings me={me} />;
    case 'deliverability': return <Deliverability />;
    default: return <WeeklyOverview me={me} />;
  }
}
