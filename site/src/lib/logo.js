// Geometry for the code-drawn aipolicy wordmark (ported from pages/Logo.dc.html).
export function logoVals({ size = 40, variant = 'dark' } = {}) {
  const wordmarkSize = Math.round(size * 0.66);
  return {
    wordmarkSize,
    dotSize: Math.max(6, Math.round(size * 0.135)),
    dotGap: Math.max(3, Math.round(size * 0.085)),
    iWidth: Math.max(8, Math.round(size * 0.185)),
    iBarWidth: Math.max(3, Math.round(size * 0.065)),
    iBarHeight: Math.round(wordmarkSize * 0.56),
    aiLineW: Math.round(wordmarkSize * 0.62),
    aLineH: Math.max(2, Math.round(size * 0.04)),
    aLineBottom: -Math.max(2, Math.round(size * 0.06)),
    inkColor: variant === 'light' ? '#F6F3EC' : '#161A22',
    accentColor: variant === 'light' ? '#E8785A' : '#B23B2E',
  };
}
