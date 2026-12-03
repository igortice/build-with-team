// O botão "Abrir o show", depois do Gravado: descomprime as partes do team.html que vêm na página,
// passa a biblioteca ao carregador do viewer, já descomprimida, e abre o show num quadro.
// O quadro aparece antes de receber o show, para o fluxo medir o espaço certo ao enquadrar.
(() => {
  const botao = document.querySelector('.abrir-show');
  if (!botao) return;
  const quadro = document.getElementById('quadro-show'), frame = quadro.querySelector('iframe');
  let carregado = false;
  botao.addEventListener('click', async () => {
    const abrir = quadro.hidden;
    quadro.hidden = !abrir;
    botao.setAttribute('aria-expanded', String(abrir));
    botao.textContent = abrir ? 'Fechar o show' : 'Abrir o show';
    if (!abrir || carregado) return;
    carregado = true;
    botao.parentElement.querySelector('.erro-show')?.remove(); // uma tentativa nova apaga o aviso da anterior
    try {
      const bin = Uint8Array.from(atob(document.getElementById('show-dados').textContent.trim()), (c) => c.charCodeAt(0));
      const p = JSON.parse(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
      // a biblioteca já está descomprimida aqui: vai como JSON, e o carregador do viewer monta o resto
      const biblioteca = `<script type="text/plain" id="biblioteca" data-forma="json">${JSON.stringify({ css: p.css, modulos: p.modulos }).replace(/</g, '\\u003c')}<\/script>`;
      frame.srcdoc = p.viewer.split(p.marcador).join(biblioteca);
      quadro.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (e) {
      console.error('o show não abriu aqui:', e);
      carregado = false;
      quadro.hidden = true;
      botao.setAttribute('aria-expanded', 'false');
      botao.textContent = 'Abrir o show';
      // uma mensagem só, mesmo que a pessoa tente de novo
      if (!botao.parentElement.querySelector('.erro-show')) botao.insertAdjacentHTML('afterend', '<p class="vazio erro-show">Este navegador não abriu o show aqui. Use o <code>/build-with-team-show</code>.</p>');
    }
  });
})();
