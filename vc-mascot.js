/* ═══════════════════════════════════════════════════════════════
 *  vc-mascot.js — "Balam" the jaguar, Belize's national animal
 *  Mr. EdLo's Virtual Classroom · edlovirtualclassroom.com
 *
 *  Design system (DESIGN-SYSTEM.md, Dec 2026): one Balam per page, 52px,
 *  beside the greeting line in the header. Outline and spots navy-900
 *  (#0f2a52), bandana and eyes aqua-700 (#0b7285). He waves gently and shows
 *  one short greeting bubble that rotates English → Spanish → Kriol.
 *  He never jumps out over the logo and never grows past 56px.
 *  Under prefers-reduced-motion he stays still (styles in vc-site.css).
 *
 *  Usage: the page carries a still picture as a fallback,
 *    <div class="vc-greeting"><img class="vc-balam" src="/assets/mascot/balam.svg" ...><p>…</p></div>
 *  and loads <script src="/vc-mascot.js?v=…"></script> after it. The script
 *  swaps the picture for a drawing whose paw can wave, and adds the bubble.
 *  If the script does not run, the still picture stays.
 *  Optional: <body data-mascot-off> keeps the still picture only.
 *
 *  Rebuilt Dec 11, 2026 (design system step 5): the 12-second logo flip and
 *  the jump-out are gone. Styles live in vc-site.css (section "Balam").
 * ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var GREETINGS = ['Welcome!', '¡Bienvenidos!', 'Gud day!', 'Come in!'];

  /* Same drawing as /assets/mascot/balam.svg; the paw is grouped so it can wave. */
  var SVG =
    '<svg viewBox="0 0 120 130" width="52" height="56" role="img" aria-label="Balam the jaguar, waving" focusable="false">' +
    '<path d="M42 96 Q60 88 78 96 L78 124 Q60 130 42 124 Z" fill="#E8A33D" stroke="#0f2a52" stroke-width="2"/>' +
    '<path d="M40 92 Q60 100 80 92 L78 104 Q60 111 42 104 Z" fill="#0b7285"/>' +
    '<path d="M56 104 L64 104 L62 116 L58 116 Z" fill="#0b7285" opacity="0.85"/>' +
    '<circle cx="34" cy="36" r="11" fill="#E8A33D" stroke="#0f2a52" stroke-width="2"/><circle cx="34" cy="36" r="5.5" fill="#C77B4A"/>' +
    '<circle cx="86" cy="36" r="11" fill="#E8A33D" stroke="#0f2a52" stroke-width="2"/><circle cx="86" cy="36" r="5.5" fill="#C77B4A"/>' +
    '<circle cx="60" cy="62" r="32" fill="#E8A33D" stroke="#0f2a52" stroke-width="2"/>' +
    '<g fill="#0f2a52"><circle cx="44" cy="40" r="3"/><circle cx="60" cy="35" r="2.6"/><circle cx="76" cy="40" r="3"/>' +
    '<circle cx="33" cy="60" r="2.6"/><circle cx="87" cy="60" r="2.6"/><circle cx="40" cy="76" r="2.2"/><circle cx="80" cy="76" r="2.2"/></g>' +
    '<ellipse cx="60" cy="76" rx="15" ry="11" fill="#FBE8C8"/>' +
    '<path d="M54 69 Q60 65 66 69 Q60 76 54 69 Z" fill="#3a2414"/>' +
    '<path d="M60 73 L60 79" fill="none" stroke="#3a2414" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M50 79 Q60 86 70 79" fill="none" stroke="#3a2414" stroke-width="2" stroke-linecap="round"/>' +
    '<ellipse cx="48" cy="58" rx="7.5" ry="8.5" fill="#fff"/><ellipse cx="72" cy="58" rx="7.5" ry="8.5" fill="#fff"/>' +
    '<circle cx="48" cy="59" r="5.4" fill="#0b7285"/><circle cx="72" cy="59" r="5.4" fill="#0b7285"/>' +
    '<circle cx="48" cy="59" r="2.8" fill="#14100c"/><circle cx="72" cy="59" r="2.8" fill="#14100c"/>' +
    '<circle cx="46.6" cy="56.8" r="1.3" fill="#fff"/><circle cx="70.6" cy="56.8" r="1.3" fill="#fff"/>' +
    '<g class="vcm-paw">' +
    '<path d="M96 88 L103 58" stroke="#E8A33D" stroke-width="13" stroke-linecap="round"/>' +
    '<circle cx="104" cy="52" r="10" fill="#E8A33D" stroke="#0f2a52" stroke-width="2"/>' +
    '<g stroke="#0f2a52" stroke-width="1.4" stroke-linecap="round"><path d="M99 46 L97 42"/><path d="M104 44 L104 40"/><path d="M109 46 L111 42"/></g>' +
    '<circle cx="100" cy="55" r="1.6" fill="#0f2a52"/><circle cx="108" cy="55" r="1.6" fill="#0f2a52"/><circle cx="104" cy="58" r="1.8" fill="#0f2a52"/>' +
    '</g></svg>';

  function init() {
    if (document.body.hasAttribute('data-mascot-off')) return;
    var img = document.querySelector('.vc-greeting img.vc-balam');
    if (!img) return;                                   /* page without the new header: do nothing */

    var balam = document.createElement('span');
    balam.className = 'vcm-balam';
    balam.innerHTML = SVG;                              /* trusted constant, no user data */
    img.parentNode.replaceChild(balam, img);

    var bubble = document.createElement('span');
    bubble.className = 'vcm-bubble';
    bubble.setAttribute('aria-hidden', 'true');        /* the greeting line already says hello */
    bubble.textContent = GREETINGS[0];
    balam.parentNode.insertBefore(bubble, balam.nextSibling);

    /* New greeting every 12 s, in step with the wave (vcmWave in vc-site.css is 12 s).
       Reduced motion: he stays still and the bubble keeps its first greeting. */
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) return;
    var i = 0;
    setInterval(function () {
      i = (i + 1) % GREETINGS.length;
      bubble.textContent = GREETINGS[i];
    }, 12000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
