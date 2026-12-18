// The other ربعي characters. Tamra (the date) is drawn in app.js; these seven share its skeleton:
// viewBox 0 0 120 140, an `.all` group that the mood animations move, `.armL/.armR` bars that point outward,
// and one `.f-<mood>` face group per mood. The agent's colour (--c) is one small accent on each.
(function () {
  const n = (v) => Math.round(v * 10) / 10;

  // A two-eyed face in five moods. l/r = eye centres, y = eye height, my = mouth height, e = eye radius.
  function face(l, r, y, my, e, o = {}) {
    const mx = (l + r) / 2, lash = o.lash ? `<path class="ks thin" d="M${l - e - 2} ${y - 2}l-4 -3M${r + e + 2} ${y - 2}l4 -3"/>` : '';
    const eyes = (k) => `<ellipse class="ew eye" cx="${l}" cy="${y}" rx="${n(e * k)}" ry="${n(e * k * 1.15)}"/><ellipse class="ew eye" cx="${r}" cy="${y}" rx="${n(e * k)}" ry="${n(e * k * 1.15)}"/>` +
      `<g class="pupils"><circle class="kc" cx="${l}" cy="${y}" r="${n(e * k * 0.62)}"/><circle class="kc" cx="${r}" cy="${y}" r="${n(e * k * 0.62)}"/>` +
      `<circle class="hl" cx="${n(l + e * 0.3)}" cy="${n(y - e * 0.35)}" r="${n(e * 0.22)}"/><circle class="hl" cx="${n(r + e * 0.3)}" cy="${n(y - e * 0.35)}" r="${n(e * 0.22)}"/></g>`;
    return (
      `<g class="f f-idle"><path class="ks" d="M${l - e} ${y}q${e} ${n(e * 0.8)} ${2 * e} 0M${r - e} ${y}q${e} ${n(e * 0.8)} ${2 * e} 0"/><path class="ks thin" d="M${mx - 4} ${my}q4 3 8 0"/></g>` +
      `<g class="f f-working">${eyes(1)}${lash}<path class="ks" d="M${l - e - 2} ${n(y - e - 5)}l${2 * e + 1} 3.5M${r + e + 2} ${n(y - e - 5)}l${-2 * e - 1} 3.5"/><path class="ks thin" d="M${mx - 4} ${my}h8"/></g>` +
      `<g class="f f-permission">${eyes(1.22)}${lash}<ellipse class="kc" cx="${mx}" cy="${my + 1}" rx="3.2" ry="4.2"/></g>` +
      `<g class="f f-done"><path class="ks" d="M${l - e} ${y + 1}q${e} ${n(-e * 1.5)} ${2 * e} 0M${r - e} ${y + 1}q${e} ${n(-e * 1.5)} ${2 * e} 0"/><path class="kc" d="M${mx - 6} ${my - 2}h12q-1 8 -6 8t-6 -8z"/></g>` +
      `<g class="f f-error"><path class="ks" d="M${l - e} ${y - e}l${2 * e} ${2 * e}M${l + e} ${y - e}l${-2 * e} ${2 * e}M${r - e} ${y - e}l${2 * e} ${2 * e}M${r + e} ${y - e}l${-2 * e} ${2 * e}"/><path class="ks thin" d="M${mx - 5} ${my + 2}q5 -5 10 0"/></g>`
    );
  }
  const ticks = (x, y) => `<g class="ticks" transform="translate(${x} ${y})"><path d="M0 -8l7 -5"/><path d="M3 0h9"/><path d="M0 8l7 5"/></g>`;
  const steam = (x, y) => `<g class="steam"><path d="M${x} ${y}q-5 -6 0 -11q5 -6 0 -12"/><path d="M${x + 9} ${y + 2}q-4 -5 0 -9q4 -5 0 -9"/></g>`;
  const blush = (l, r, y) => `<ellipse class="blush" cx="${l}" cy="${y}" rx="5" ry="3"/><ellipse class="blush" cx="${r}" cy="${y}" rx="5" ry="3"/>`;

  const art = {
    // A saker falcon, the UAE's bird: dark cap, pale cheeks, a dark stripe under each eye, yellow eye rings, hooked beak.
    falcon: () =>
      '<path fill="#f2b52c" d="M39 131q0 -6 9 -6t9 6zM63 131q0 -6 9 -6t9 6z"/><rect class="acc" x="66" y="120" width="12" height="4.5" rx="2.2"/>' +
      '<g transform="translate(34 92)"><g class="armL"><path fill="#5d4333" d="M5 -10q-26 -5 -38 10q18 9 38 4z"/></g></g>' +
      '<g transform="translate(86 92)"><g class="armR"><path fill="#5d4333" d="M-5 -10q26 -5 38 10q-18 9 -38 4z"/></g></g>' +
      '<ellipse fill="#8a6a52" cx="60" cy="99" rx="30" ry="29"/><ellipse fill="#f6ead6" cx="60" cy="103" rx="20" ry="22"/>' +
      '<path fill="#8a6a52" d="M50 97q2 -4 4 0q-2 4 -4 0zM66 97q2 -4 4 0q-2 4 -4 0zM58 105q2 -4 4 0q-2 4 -4 0zM49 111q2 -4 4 0q-2 4 -4 0zM67 111q2 -4 4 0q-2 4 -4 0zM58 118q2 -4 4 0q-2 4 -4 0z"/>' +
      '<circle fill="#f6ead6" cx="60" cy="54" r="31"/>' +
      '<path fill="#6a4c3b" d="M28.400 56a31.600 31.600 0 0 1 63.200 0q-13.600 -9 -26.600 3l-5 6l-5 -6q-13 -12 -26.600 -3z"/>' +
      '<path fill="#6a4c3b" d="M36 63q-1 12 7 18q3 -8 1 -17zM84 63q1 12 -7 18q-3 -8 -1 -17z"/>' +
      '<g class="ring"><circle fill="#f2b52c" cx="46" cy="58" r="8.8"/><circle fill="#f2b52c" cx="74" cy="58" r="8.8"/></g>' +
      face(46, 74, 58, 71, 5.6) +
      '<g class="only-idle"><path fill="#7a4a2a" d="M27 60q-2 -39 33 -39q35 0 33 39q-33 9 -66 0z"/><path fill="none" stroke="#a06a42" stroke-width="2" stroke-dasharray="3 3" d="M60 23v42M31 52q29 8 58 0"/><path fill="#c8102e" d="M60 23q-7 -13 1 -20q6 9 -1 20z"/><circle fill="#e8b84a" cx="60" cy="24" r="3"/></g>' +
      '<path fill="#f2b52c" d="M51 65q9 -7 18 0l-2 5h-14z"/><path fill="#3d4048" d="M53 69h14q0 6 -3.5 9q-2.500 3 -3.500 6q-1 -3 -3.500 -6q-3.500 -3 -3.500 -9z"/><path fill="#fff" fill-opacity=".35" d="M55.500 70h4v5q-3 -1 -4 -5z"/>' +
      ticks(102, 48),

    dallah: () =>
      steam(34, 40) +
      '<path fill="none" stroke="#d7951a" stroke-width="6.5" stroke-linecap="round" d="M86 74q20 -3 17 15q-3 15 -17 15"/>' +
      '<path fill="#e2a01c" d="M36 86q-18 -7 -26 -27q11 6 17 3q6 7 15 10z"/>' +
      '<ellipse fill="#b97c12" cx="60" cy="121" rx="21" ry="5.5"/><ellipse fill="#eeb226" cx="60" cy="94" rx="30" ry="27"/>' +
      '<path fill="#eeb226" d="M44 74q-5 -15 4 -24h24q9 9 4 24z"/><path fill="#f3c23c" d="M47 49q13 -22 26 0z"/><path fill="#f3c23c" d="M60 12l4.5 15h-9z"/><circle fill="#f3c23c" cx="60" cy="28" r="4"/>' +
      '<rect class="acc" x="46" y="47" width="28" height="5.5" rx="2.7"/>' +
      '<path fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round" d="M39 86q2 -11 11 -15"/>' +
      blush(43, 77, 101) + face(49, 71, 93, 103, 4.6) + ticks(104, 60),

    cat: () =>
      '<path fill="none" stroke="#e7b687" stroke-width="10" stroke-linecap="round" d="M80 124q22 2 18 -17"/><path fill="none" stroke="#b9794a" stroke-width="10" stroke-dasharray="3.5 7" d="M88 125q13 -1 11 -15"/>' +
      '<ellipse fill="#e7b687" cx="60" cy="108" rx="23" ry="23"/><ellipse fill="#f8e7d0" cx="60" cy="112" rx="12" ry="15"/>' +
      '<ellipse fill="#f8e7d0" cx="49" cy="129" rx="9" ry="5"/><ellipse fill="#f8e7d0" cx="71" cy="129" rx="9" ry="5"/>' +
      '<g class="earL"><path fill="#e7b687" d="M34 62L10 24L54 44z"/><path fill="#f6b8ae" d="M33 55L19 32L46 45z"/></g>' +
      '<g class="earR"><path fill="#e7b687" d="M86 62L110 24L66 44z"/><path fill="#f6b8ae" d="M87 55L101 32L74 45z"/></g>' +
      '<ellipse fill="#e7b687" cx="60" cy="68" rx="33" ry="27"/>' +
      '<path fill="none" stroke="#c58c5a" stroke-width="2.6" stroke-linecap="round" d="M53 45v8M60 43v10M67 45v8M30 70h7M83 70h7"/>' +
      '<ellipse fill="#f8e7d0" cx="60" cy="80" rx="12" ry="8.5"/><path fill="#ec8f86" d="M57 76h6l-3 3.6z"/>' +
      '<path fill="none" class="accs" stroke-width="4.5" stroke-linecap="round" d="M43 92q17 8 34 0"/><circle class="acc" cx="60" cy="99" r="4"/>' +
      face(46, 74, 66, 85, 6.2) + ticks(102, 76),

    camel: () =>
      '<ellipse fill="#d7a468" cx="80" cy="92" rx="14" ry="11"/>' +
      '<rect fill="#d7a468" x="37" y="114" width="10" height="16" rx="4.5"/><rect fill="#d7a468" x="73" y="114" width="10" height="16" rx="4.5"/>' +
      '<rect fill="#e3b47c" x="49" y="116" width="10" height="16" rx="4.5"/><rect fill="#e3b47c" x="61" y="116" width="10" height="16" rx="4.5"/>' +
      '<path fill="#6f4a2a" d="M37 126h10v2.5q-5 3 -10 0zM73 126h10v2.5q-5 3 -10 0zM49 128h10v2.5q-5 3 -10 0zM61 128h10v2.5q-5 3 -10 0z"/>' +
      '<ellipse fill="#e3b47c" cx="60" cy="104" rx="29" ry="19"/><rect fill="#e3b47c" x="50" y="62" width="20" height="34" rx="9"/>' +
      '<path fill="none" class="accs" stroke-width="4.5" stroke-linecap="round" d="M49 86q11 7 22 0"/><path class="acc" d="M56 89h8l1 12h-10z"/>' +
      '<circle fill="#e3b47c" cx="34" cy="40" r="9"/><circle fill="#e3b47c" cx="86" cy="40" r="9"/><circle fill="#c78f5a" cx="34" cy="40" r="4.5"/><circle fill="#c78f5a" cx="86" cy="40" r="4.5"/>' +
      '<ellipse fill="#e3b47c" cx="60" cy="50" rx="27" ry="23"/><circle fill="#efc893" cx="49" cy="28" r="9"/><circle fill="#efc893" cx="60" cy="24" r="10"/><circle fill="#efc893" cx="71" cy="28" r="9"/>' +
      '<ellipse fill="#f5dab0" cx="60" cy="62" rx="15" ry="10.5"/><path fill="none" stroke="#8a5d36" stroke-width="2" stroke-linecap="round" d="M56 57v2M64 57v2"/>' +
      blush(41, 79, 57) + face(48, 72, 47, 65, 5.2, { lash: true }) + ticks(100, 44),

    istikan: () =>
      steam(55, 26) +
      '<ellipse fill="#f1ede6" cx="60" cy="124" rx="35" ry="8"/><ellipse fill="none" class="accs" stroke-width="2" cx="60" cy="124" rx="35" ry="8"/><ellipse fill="#d9d4cb" cx="60" cy="123" rx="20" ry="4"/>' +
      '<g transform="translate(42 88)"><g class="armL"><rect fill="#c9401a" x="-18" y="-5" width="20" height="10" rx="5"/></g></g>' +
      '<g transform="translate(78 88)"><g class="armR"><rect fill="#c9401a" x="-2" y="-5" width="20" height="10" rx="5"/></g></g>' +
      '<clipPath id="rb-ist"><path d="M36 36q-2 24 8 38q-11 17 -5 42q21 8 42 0q6 -25 -5 -42q10 -14 8 -38z"/></clipPath>' +
      '<g clip-path="url(#rb-ist)"><rect fill="#fff" fill-opacity=".13" x="30" y="30" width="60" height="92"/><g class="tea"><rect fill="#d9360f" x="30" y="38" width="60" height="90"/><rect fill="#f0602a" x="30" y="38" width="60" height="4"/></g></g>' +
      '<path fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" d="M36 36q-2 24 8 38q-11 17 -5 42q21 8 42 0q6 -25 -5 -42q10 -14 8 -38"/>' +
      '<ellipse fill="#fff" fill-opacity=".1" stroke="#e8b84a" stroke-width="2.4" cx="60" cy="36" rx="24" ry="5"/>' +
      '<path fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3.5" stroke-linecap="round" d="M43 46q0 12 4 20"/>' +
      face(51, 69, 88, 99, 4.4),

    ayn: () =>
      '<path class="ayn" d="M82 38C70 22 42 24 42 44C42 58 58 62 70 62C44 64 30 80 34 100C38 122 70 126 90 114"/>' +
      '<path fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="4" stroke-linecap="round" d="M50 34q6 -8 16 -7M38 90q2 -12 12 -18"/>' +
      '<circle fill="#111418" cx="67" cy="45" r="12"/>' +
      '<g class="f f-idle"><circle fill="#f4f6f0" cx="67" cy="45" r="8.5"/><path class="ks thin" d="M62 46h10"/><path class="ks thin" d="M56 115q5 4 10 0"/></g>' +
      '<g class="f f-working"><circle class="eye" fill="#f4f6f0" cx="67" cy="45" r="8.5"/><g class="pupils"><circle class="kc" cx="68" cy="46" r="4.6"/><circle class="hl" cx="70" cy="44" r="1.5"/></g><path fill="#111418" d="M56 36h22v6q-11 -3 -22 0z"/><path class="ks thin" d="M56 116h10"/></g>' +
      '<g class="f f-permission"><circle fill="#f4f6f0" cx="67" cy="45" r="9.5"/><g class="pupils"><circle class="kc" cx="67" cy="45" r="5.4"/><circle class="hl" cx="69.5" cy="42.5" r="1.8"/></g><ellipse fill="#e2557a" stroke="#111418" stroke-width="2" cx="61" cy="116" rx="3.6" ry="4.6"/></g>' +
      '<g class="f f-done"><circle fill="#f4f6f0" cx="67" cy="45" r="8.5"/><path class="ks thin" d="M61.5 47q5.5 -8 11 0"/><path class="kc" d="M54 112h14q-1 8 -7 8t-7 -8z"/></g>' +
      '<g class="f f-error"><circle fill="#f4f6f0" cx="67" cy="45" r="8.5"/><path class="ks thin" d="M63 41l8 8M71 41l-8 8"/><path class="ks thin" d="M56 118q5 -5 10 0"/></g>' +
      ticks(88, 34),

    robot: () =>
      '<rect fill="#1657e0" x="44" y="108" width="11" height="20" rx="4.5"/><rect fill="#1657e0" x="65" y="108" width="11" height="20" rx="4.5"/>' +
      '<g transform="translate(32 86)"><g class="armL"><rect fill="#1657e0" x="-17" y="-5" width="20" height="10" rx="5"/><circle class="acc" cx="-17" cy="0" r="5.5"/></g></g>' +
      '<g transform="translate(88 86)"><g class="armR"><rect fill="#1657e0" x="-3" y="-5" width="20" height="10" rx="5"/><circle class="acc" cx="17" cy="0" r="5.5"/></g></g>' +
      '<path stroke="#1f6bff" stroke-width="4" stroke-linecap="round" d="M60 52V37"/><circle class="acc ant" cx="60" cy="31" r="7.5"/><circle fill="#fff" fill-opacity=".5" cx="57.5" cy="28.5" r="2.2"/>' +
      '<rect fill="#1f6bff" x="28" y="50" width="64" height="62" rx="18"/><path fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="4" stroke-linecap="round" d="M36 66q2 -8 10 -9"/>' +
      '<rect fill="#0b0f1c" x="37" y="62" width="46" height="36" rx="9"/>' +
      '<g class="f f-idle"><path class="ks thin" d="M44 77h10M66 77h10M55 86q5 4 10 0"/></g>' +
      '<g class="f f-working"><g class="pupils"><path class="ks" d="M45 73h8M45 81h8M49 73v8M67 73h8M67 81h8M71 73v8"/></g><path class="ks thin" d="M55 90h10"/></g>' +
      '<g class="f f-permission"><path class="ks" d="M49 72v10M44 77h10M71 72v10M66 77h10"/><circle fill="none" class="ks thin" cx="60" cy="90" r="3"/></g>' +
      '<g class="f f-done"><path class="ks" d="M44 79l5 -6l5 6M66 79l5 -6l5 6"/><path class="ks thin" d="M53 86q7 8 14 0"/></g>' +
      '<g class="f f-error"><path class="ks" d="M45 73l8 8M53 73l-8 8M67 73l8 8M75 73l-8 8"/><path class="ks thin" d="M54 92q6 -6 12 0"/></g>' +
      ticks(100, 60),
  };

  const SPARK = 'M0 -7Q1 -1 7 0Q1 1 0 7Q-1 1 -7 0Q-1 -1 0 -7z';
  const list = [
    { id: 'tamra', name: 'Tamra', ar: 'تمرة' }, { id: 'falcon', name: 'Falcon', ar: 'صقّور' }, { id: 'dallah', name: 'Dallah', ar: 'دلّة' },
    { id: 'cat', name: 'Sand cat', ar: 'قطّ الرمال' }, { id: 'camel', name: 'Camel', ar: 'جمل' }, { id: 'istikan', name: 'Istikan', ar: 'استكان' },
    { id: 'ayn', name: 'Ayn', ar: 'عين' }, { id: 'robot', name: 'Robot', ar: 'ربعي بوت' },
  ];
  let seq = 0;
  const uniq = (s) => { const n = ++seq; return s.replace(/(id="|url\(#)(rb-[a-z0-9-]+)/g, '$1$2-' + n); };
  window.RabeiChars = {
    list,
    has: (id) => !!art[id],
    // Put character `ch` on one buddy element (Tamra's own drawing is kept aside so it can come back).
    dress(b, ch) {
      const want = art[ch] ? ch : '';
      if ((b.dataset.ch || '') === want) return b;
      if (b._tamra === undefined) b._tamra = b.innerHTML;
      const badge = b.querySelector('.badge'); const mark = badge ? badge.textContent : '';
      b.innerHTML = want ? this.html(want) : b._tamra;
      if (want) b.dataset.ch = want; else delete b.dataset.ch;
      b.querySelector('.badge').textContent = mark;
      return b;
    },
    dressAll(ch) { this.current = ch; document.querySelectorAll('.buddy:not([data-pick])').forEach((b) => this.dress(b, ch)); },
    // innerHTML for a `.buddy` element. Tamra is not here: app.js draws it. Ids inside a drawing (clip paths) get a
    // number per drawing: with one shared id, a hidden buddy blanks the clip on every visible one in Chromium.
    html: (id) => uniq(
      '<svg viewBox="0 0 120 140"><ellipse class="shadow" cx="60" cy="134" rx="26" ry="4"/>' +
      '<g transform="translate(60 132)"><g class="all"><g transform="translate(-60 -132)">' + art[id]() + '</g></g></g>' +
      `<g class="sparks"><path d="${SPARK}" transform="translate(12 46) scale(1.2)"/><path d="${SPARK}" transform="translate(108 38)"/><path d="${SPARK}" transform="translate(20 16) scale(.8)"/><path d="${SPARK}" transform="translate(106 74) scale(.7)"/></g></svg>` +
      '<span class="badge"></span><span class="zz">z</span>'),
  };
})();
