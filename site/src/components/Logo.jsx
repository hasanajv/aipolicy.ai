// Preact twin of Logo.astro, for use inside hydrated islands.
import { logoVals } from '../lib/logo.js';
export default function Logo({ size = 40, variant = 'dark', href = '/' }) {
  const v = logoVals({ size, variant });
  const word = `font-family:'Space Grotesk', sans-serif; font-weight:700; font-size:${v.wordmarkSize}px; letter-spacing:-0.02em; -webkit-text-stroke:1px ${v.inkColor};`;
  return (
    // Screen readers say the name as one word (usability review 1 Dec 2026, fix 23), as Logo.astro does.
    <a href={href} aria-label={href === '/' ? 'aipolicy — home' : 'aipolicy'} style={`display:inline-flex; align-items:flex-end; text-decoration:none; color:${v.inkColor}; line-height:1; letter-spacing:-0.015em;`}>
      <span style="position:relative; display:inline-block;">
        <span style={word}>a</span>
        <span aria-hidden="true" style={`position:absolute; left:50%; bottom:${v.aLineBottom}px; transform:translateX(-50%); width:${v.aiLineW}px; height:${v.aLineH}px; background:${v.accentColor};`}></span>
      </span>
      <span style={`position:relative; display:inline-flex; flex-direction:column; align-items:center; width:${v.iWidth}px; margin:0 1px;`}>
        <span style={`position:absolute; inset:0; overflow:hidden; color:transparent; font-family:'Space Grotesk', sans-serif; font-weight:700; font-size:${v.wordmarkSize}px; line-height:1; text-align:center;`}>i</span>
    <span aria-hidden="true" style={`width:${v.dotSize}px; height:${v.dotSize}px; background:${v.accentColor}; transform:rotate(45deg); margin-bottom:${v.dotGap}px;`}></span>
        <span style={`width:${v.iBarWidth}px; height:${v.iBarHeight}px; background:${v.inkColor}; border-radius:1px;`}></span>
      </span>
      <span style={word}>policy</span>
    </a>
  );
}
