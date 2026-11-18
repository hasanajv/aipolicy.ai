// Justified running text in the admin panel, as on the website (see site/src/layouts/BaseLayout.astro).
      // Running text is set justified (both edges straight) everywhere. Only real paragraphs are touched: text that is
      // left-aligned and long enough to wrap. Centred text, headings, labels, buttons, tables and code keep their own
      // alignment. Hyphenation follows the language of the text so that justified lines do not open wide gaps.
      (function () {
        var SEL = 'p, li, dd, blockquote';
        var SKIP = 'nav, button, label, table, pre, code, summary, figcaption, [data-no-justify], .hb-nav, .hp, input, textarea, select';
        function mark(root) {
          var list = root.querySelectorAll ? root.querySelectorAll(SEL) : [];
          for (var i = 0; i < list.length; i++) {
            var el = list[i];
            if (el.__tj) continue; el.__tj = 1;
            if ((el.textContent || '').trim().length < 90) continue;
            if (el.closest(SKIP)) continue;
            if (el.querySelector('p, ul, ol, table, div')) continue;      // a container, not a paragraph
            var a = getComputedStyle(el).textAlign;
            if (a !== 'start' && a !== 'left') continue;
            // A long unbreakable piece inside the paragraph (a link or tag that may not wrap) would force the line
            // before it to be stretched with wide gaps: such paragraphs stay left-aligned.
            var kids = el.querySelectorAll('a, span, strong, em, b, code'), solid = false;
            for (var k = 0; k < kids.length && !solid; k++) {
              var cs = getComputedStyle(kids[k]);
              if ((cs.whiteSpace === 'nowrap' || cs.display === 'inline-block' || cs.display === 'inline-flex') && (kids[k].textContent || '').trim().length > 14) solid = true;
            }
            if (!solid) el.classList.add('tj');
          }
        }
        function run() { mark(document.body); }
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
        var pending = false;
        new MutationObserver(function () { if (pending) return; pending = true; requestAnimationFrame(function () { pending = false; run(); }); })
          .observe(document.documentElement, { childList: true, subtree: true });
      })();
