// AIPolicy News control centre: #/aipolicy-news/<part>[/<id>]
import NewsDashboard from './Dashboard.jsx';
import Control from './Control.jsx';
import NewsSources from './Sources.jsx';
import Candidates from './Candidates.jsx';
import Articles, { ArticleEditor } from './Articles.jsx';
import Prompts from './Prompts.jsx';
import Images from './Images.jsx';
import Calendar from './Calendar.jsx';
import Costs from './Costs.jsx';
import NewsSettings from './Settings.jsx';
import DatasetUpdates from './DatasetUpdates.jsx';
import DailyRuns from './DailyRuns.jsx';
import UpdateArticles from './UpdateArticles.jsx';

export default function NewsArea({ sub, item, me }) {
  switch (sub) {
    case 'control': return <Control />;
    case 'sources': return <NewsSources />;
    case 'candidates': return <Candidates />;
    case 'dataset-updates': return <DatasetUpdates />;   // M7.6
    case 'update-articles': return <UpdateArticles />;   // Phase 4 (7 Dec 2026): aipolicy updates
    case 'articles': return item ? <ArticleEditor key={item} id={item} /> : <Articles />;
    case 'prompts': return <Prompts />;
    case 'images': return <Images />;
    case 'calendar': return <Calendar />;
    case 'daily-runs': return <DailyRuns me={me} />;   // aipolicy 2.0 Mode A: one AI window a day
    case 'costs': return <Costs me={me} />;
    case 'settings': return <NewsSettings me={me} />;
    default: return <NewsDashboard />;
  }
}
