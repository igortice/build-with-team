(() => {
  // Always scroll to the current step on reload.
  history.scrollRestoration = 'manual';
  const NS = 'http://www.w3.org/2000/svg';
  function draw() {
    for (const f of document.querySelectorAll('.fluxo')) {
      // Keep reviewers in a single row when possible, otherwise use a grid inside the parallel group.
      const fan = f.querySelector('[data-no="revs"]');
      fan.classList.remove('empilha');
      if (fan.scrollWidth > f.clientWidth - 112) fan.classList.add('empilha');
      let svg = f.querySelector(':scope > svg.ligas');
      if (!svg) { svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'ligas'); f.prepend(svg); }
      const f0 = f.getBoundingClientRect();
      const r = (el) => { const b = el.getBoundingClientRect(); return { x: b.left - f0.left, y: b.top - f0.top, w: b.width, h: b.height, cx: b.left - f0.left + b.width / 2 }; };
      const no = (k) => f.querySelector(`[data-no="${k}"]`);
      const revs = [...f.querySelectorAll('[data-no="rev"]')];
      const singleLine = !fan.classList.contains('empilha');
      const out = [];
      // Curve from the bottom of A to the top edge of B.
      const arrow = (a, b, cls = '') => {
        const A = r(a), B = r(b), y1 = A.y + A.h, y2 = B.y - 2, m = (y1 + y2) / 2;
        out.push(`<path class="${cls}" d="M${A.cx} ${y1} C${A.cx} ${m} ${B.cx} ${m} ${B.cx} ${y2}" marker-end="url(#seta)"/>`);
      };
      arrow(no('voce'), no('spec'));
      arrow(no('spec'), no('aprova'));
      arrow(no('aprova'), no('builder'));
      // Dim removed lenses and omit their arrows because they no longer run.
      if (singleLine && revs.length) for (const e of revs.filter((x) => !x.classList.contains('sai'))) { arrow(no('builder'), e); arrow(e, no('pass')); }
      else { arrow(no('builder'), fan); arrow(fan, no('pass')); }
      // Acceptance runs after all reviewers pass and before the summary. Disconnect a removed role.
      const ac = no('aceite'), withAcceptance = !!ac && !ac.classList.contains('sai');
      if (withAcceptance) { arrow(no('pass'), ac); arrow(ac, no('resumo')); } else arrow(no('pass'), no('resumo'));
      // Place the affirmative label above any removed acceptance card to prevent clipping.
      const P = r(no('pass')), B = r(no('builder')), R = r(ac || no('resumo')), L = r(fan);
      out.push(`<text x="${P.cx + 8}" y="${(P.y + P.h + R.y) / 2 + 4}">${TEXTOS.setas.sim}</text>`);
      // Route the negative branch left of the cards. Leave another lane for the acceptance loop.
      const x = Math.max(withAcceptance ? 18 : 4, Math.min(B.x, L.x, P.x) - 30), radius = 12, yp = P.y + P.h / 2, yb = B.y + B.h / 2;
      out.push(`<path class="volta" d="M${P.x} ${yp} L${x + radius} ${yp} Q${x} ${yp} ${x} ${yp - radius} L${x} ${yb + radius} Q${x} ${yb} ${x + radius} ${yb} L${B.x - 2} ${yb}" marker-end="url(#seta)"/>`);
      out.push(`<text x="${x + 10}" y="${yp - 8}">${TEXTOS.setas.nao}</text>`);
      if (withAcceptance) {
        // Route missing criteria outside the negative branch and rejoin the Builder above it.
        const A = r(ac), xa = Math.max(4, Math.min(x, A.x - 30) - 14), ya = A.y + A.h / 2, yb2 = yb - 9;
        out.push(`<path class="volta" d="M${A.x} ${ya} L${xa + radius} ${ya} Q${xa} ${ya} ${xa} ${ya - radius} L${xa} ${yb2 + radius} Q${xa} ${yb2} ${xa + radius} ${yb2} L${B.x - 2} ${yb2}" marker-end="url(#seta)"/>`);
        // Position the label beside the return path in the gap above acceptance, clear of the cards.
        out.push(`<text x="${xa + 10}" y="${A.y - 10}">${TEXTOS.setas.faltou}</text>`);
      }
      svg.innerHTML = out.join('');
    }
  }
  addEventListener('load', () => { draw(); document.getElementById('atual')?.scrollIntoView({ block: 'start', behavior: 'instant' }); });
  // Recompute arrows when the available width changes, including in a resized split panel.
  let t; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(draw, 60); }).observe(document.body);
})();
