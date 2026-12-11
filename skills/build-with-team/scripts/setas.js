(() => {
  // ao recarregar, a página vai sempre para o passo atual, e não para a rolagem antiga
  history.scrollRestoration = 'manual';
  const NS = 'http://www.w3.org/2000/svg';
  function desenha() {
    for (const f of document.querySelectorAll('.fluxo')) {
      // os revisores ficam numa linha só quando cabem; senão, numa grade dentro de uma caixa "em paralelo"
      const leque = f.querySelector('[data-no="revs"]');
      leque.classList.remove('empilha');
      if (leque.scrollWidth > f.clientWidth - 112) leque.classList.add('empilha');
      let svg = f.querySelector(':scope > svg.ligas');
      if (!svg) { svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'ligas'); f.prepend(svg); }
      const f0 = f.getBoundingClientRect();
      const r = (el) => { const b = el.getBoundingClientRect(); return { x: b.left - f0.left, y: b.top - f0.top, w: b.width, h: b.height, cx: b.left - f0.left + b.width / 2 }; };
      const no = (k) => f.querySelector(`[data-no="${k}"]`);
      const revs = [...f.querySelectorAll('[data-no="rev"]')];
      const umaLinha = !leque.classList.contains('empilha');
      const out = [];
      // de baixo de A ao topo de B, em curva, com a ponta da seta encostando em B
      const seta = (a, b, cls = '') => {
        const A = r(a), B = r(b), y1 = A.y + A.h, y2 = B.y - 2, m = (y1 + y2) / 2;
        out.push(`<path class="${cls}" d="M${A.cx} ${y1} C${A.cx} ${m} ${B.cx} ${m} ${B.cx} ${y2}" marker-end="url(#seta)"/>`);
      };
      seta(no('voce'), no('spec'));
      seta(no('spec'), no('aprova'));
      seta(no('aprova'), no('builder'));
      // a lente que sai (no update) fica no desenho, apagada, mas sem setas: ela não roda mais
      if (umaLinha && revs.length) for (const e of revs.filter((x) => !x.classList.contains('sai'))) { seta(no('builder'), e); seta(e, no('pass')); }
      else { seta(no('builder'), leque); seta(leque, no('pass')); }
      // o aceite, quando o time o tem, fica entre o "Todos PASS?" e o resumo; o que sai (no update) fica sem setas
      const ac = no('aceite'), comAceite = !!ac && !ac.classList.contains('sai');
      if (comAceite) { seta(no('pass'), ac); seta(ac, no('resumo')); } else seta(no('pass'), no('resumo'));
      // o "sim" fica no vão logo abaixo do "Todos PASS?": com o aceite que sai, também acima da caixa dele, que o cobriria
      const P = r(no('pass')), B = r(no('builder')), R = r(ac || no('resumo')), L = r(leque);
      out.push(`<text x="${P.cx + 8}" y="${(P.y + P.h + R.y) / 2 + 4}">${TEXTOS.setas.sim}</text>`);
      // não: volta ao builder, por fora, à esquerda de tudo o que fica entre os dois; com o aceite, deixa uma faixa
      // à esquerda para a volta dele
      const x = Math.max(comAceite ? 18 : 4, Math.min(B.x, L.x, P.x) - 30), raio = 12, yp = P.y + P.h / 2, yb = B.y + B.h / 2;
      out.push(`<path class="volta" d="M${P.x} ${yp} L${x + raio} ${yp} Q${x} ${yp} ${x} ${yp - raio} L${x} ${yb + raio} Q${x} ${yb} ${x + raio} ${yb} L${B.x - 2} ${yb}" marker-end="url(#seta)"/>`);
      out.push(`<text x="${x + 10}" y="${yp - 8}">${TEXTOS.setas.nao}</text>`);
      if (comAceite) {
        // faltou: do aceite ao builder, por fora da volta do "não", e entrando no builder acima dela, sem cruzá-la
        const A = r(ac), xa = Math.max(4, Math.min(x, A.x - 30) - 14), ya = A.y + A.h / 2, yb2 = yb - 9;
        out.push(`<path class="volta" d="M${A.x} ${ya} L${xa + raio} ${ya} Q${xa} ${ya} ${xa} ${ya - raio} L${xa} ${yb2 + raio} Q${xa} ${yb2} ${xa + raio} ${yb2} L${B.x - 2} ${yb2}" marker-end="url(#seta)"/>`);
        // o rótulo fica no vão entre o "Todos PASS?" e o aceite, ao lado da volta: atrás das caixas, ele sumiria
        out.push(`<text x="${xa + 10}" y="${A.y - 10}">${TEXTOS.setas.faltou}</text>`);
      }
      svg.innerHTML = out.join('');
    }
  }
  addEventListener('load', () => { desenha(); document.getElementById('atual')?.scrollIntoView({ block: 'start', behavior: 'instant' }); });
  // qualquer mudança de largura (a janela, o painel do app, a divisão da tela) redesenha as setas
  let t; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(desenha, 60); }).observe(document.body);
})();
