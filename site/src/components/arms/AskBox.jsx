// The Ask aipolicy question box (WP3.4; owner's placement of 30 Nov 2026): high on the Research page, and the same box
// on the Databases, Observatories and Analysis pages. Ask aipolicy is for paying subscribers only and is in build
// (CLAUDE.md rule 4); the chat itself is built in Phase 5, where access is checked on the server. Until then every
// visitor sees the box, example questions and "Subscribe to ask", which leads to the existing guided page
// (/research-assistant/). The question typed here is not sent anywhere. Wording: content/arms/five-arms.json `ask` (DRAFT).
import { useState } from 'preact/hooks';
import F from '../../content/arms/five-arms.json';
import { brandify } from '../Brand.jsx';

const A = F.ask;

export default function AskBox({ arm = 'research', id = 'ask' }) {
  const [q, setQ] = useState('');
  const examples = A.examples[arm] ?? A.examples.research;
  const inputId = `${id}-q`;
  return (
    <section class="ask" id={id} aria-labelledby={`${id}-h`} data-ask-box={arm}>
      <div>
        <p class="ask__kicker">{brandify(A.kicker)} <span class="arm-badge">{A.badge}</span></p>
        <h2 class="ask__title" id={`${id}-h`}>{brandify(A.title)}</h2>
        <p class="ask__text">{brandify(A.text)}</p>
      </div>
      {/* A plain link-form: GET to the guided page; the question stays in this browser (no name, so nothing is sent). */}
      <form class="ask__form" action={A.subscribeHref} method="get" onSubmit={(e) => { e.preventDefault(); location.href = A.subscribeHref; }}>
        <label class="ask__label" for={inputId}>{A.label}</label>
        <div class="ask__row">
          <input class="ask__input" id={inputId} type="text" value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder={A.placeholder} autocomplete="off" />
          <button type="submit" class="ask__submit">{A.submit}</button>
        </div>
        <p class="ask__ex-title" id={`${id}-ex`}>{A.examplesTitle}</p>
        <ul class="ask__examples" aria-labelledby={`${id}-ex`}>
          {examples.map((x) => <li><button type="button" class="ask__example" onClick={() => { setQ(x); document.getElementById(inputId)?.focus(); }}>{x}</button></li>)}
        </ul>
        <p class="ask__note">{brandify(A.note)}</p>
      </form>
    </section>
  );
}
