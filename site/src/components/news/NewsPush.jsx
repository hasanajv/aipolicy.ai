// Push notification opt-in (web push). Shown only when the API says push is configured. Nothing is requested from
// the browser until the reader presses the button; topics: breaking news and the Daily Briefing.
import { useEffect, useState } from 'preact/hooks';
import U from '../../content/news/ui.json';
import { getJson } from '../../lib/news.js';
import { apiPost } from '../../lib/api.js';
import { isApp } from '../../lib/app-mode.js';

const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };
async function registration() {
  if (isApp) return navigator.serviceWorker.ready;                 // the app's service worker includes the push handler
  return navigator.serviceWorker.register('/news-push-sw.js', { scope: '/news/' });
}

export default function NewsPush() {
  const [cfg, setCfg] = useState(null);
  const [topics, setTopics] = useState(['breaking']);
  const [state, setState] = useState('idle');      // idle | on | busy | denied | error | unsupported
  const supported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !window.Capacitor;
  useEffect(() => {
    (async () => {
      const r = await getJson('/v1/news/push/key');
      setCfg(r.ok ? r.data : { configured: false });
      if (!supported) return setState('unsupported');
      if (Notification.permission === 'denied') return setState('denied');
      try { const reg = isApp ? await navigator.serviceWorker.getRegistration() : await navigator.serviceWorker.getRegistration('/news/'); if (await reg?.pushManager.getSubscription()) setState('on'); } catch {}
    })();
  }, []);
  if (!cfg) return null;
  const on = async () => {
    setState('busy');
    try {
      if ((await Notification.requestPermission()) !== 'granted') return setState('denied');
      const reg = await registration();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(cfg.key) });
      const r = await apiPost('/v1/news/push/subscribe', { subscription: sub.toJSON(), topics, platform: isApp ? 'app' : 'web' });
      setState(r.ok ? 'on' : 'error');
    } catch { setState('error'); }
  };
  const off = async () => {
    setState('busy');
    try {
      const reg = isApp ? await navigator.serviceWorker.getRegistration() : await navigator.serviceWorker.getRegistration('/news/');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await apiPost('/v1/news/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
      setState('idle');
    } catch { setState('error'); }
  };
  const toggle = (t) => setTopics((x) => (x.includes(t) ? (x.length > 1 ? x.filter((y) => y !== t) : x) : [...x, t]));
  return (
    <section class="np-push" aria-labelledby="np-push-h">
      <h2 id="np-push-h" class="np-h3">{U.app.notifications}</h2>
      {!cfg.configured ? <p class="np-muted">{U.app.notifyUnavailable}</p>
        : state === 'unsupported' ? <p class="np-muted">{U.app.notifyUnsupported}</p>
        : state === 'denied' ? <p class="np-muted">{U.app.notifyDenied}</p>
        : <>
          <p class="np-signup__intro">{U.app.notificationsIntro}</p>
          {state !== 'on' && <fieldset class="np-push__topics"><legend class="visually-hidden">{U.app.notifications}</legend>
            <label><input type="checkbox" checked={topics.includes('breaking')} onChange={() => toggle('breaking')} /> {U.app.notifyBreaking}</label>
            <label><input type="checkbox" checked={topics.includes('briefing')} onChange={() => toggle('briefing')} /> {U.app.notifyBriefing}</label>
          </fieldset>}
          {state === 'on' ? <><p class="np-signup__thanks" role="status">{U.app.notifyActive}</p><button type="button" class="np-btn" onClick={off}>{U.app.notifyOff}</button></>
            : <button type="button" class="np-btn np-btn--ink" onClick={on} disabled={state === 'busy'}>{U.app.notifyOn}</button>}
          {state === 'error' && <p class="np-error" role="alert">{U.app.notifyError}</p>}
        </>}
    </section>
  );
}
