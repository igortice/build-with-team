// After saving, decompress the embedded team view and pass the library to its loader.
(() => {
  const button = document.querySelector('.abrir-show');
  if (!button) return;
  const container = document.getElementById('quadro-show'), frame = container.querySelector('iframe');
  let loaded = false;
  button.addEventListener('click', async () => {
    const openPage = container.hidden;
    container.hidden = !openPage;
    button.setAttribute('aria-expanded', String(openPage));
    button.textContent = openPage ? TEXTOS.show.fechar : TEXTOS.show.abrir;
    if (!openPage || loaded) return;
    loaded = true;
    button.parentElement.querySelector('.erro-show')?.remove(); // uma tentativa nova apaga o aviso da anterior
    try {
      const bin = Uint8Array.from(atob(document.getElementById('show-dados').textContent.trim()), (c) => c.charCodeAt(0));
      const p = JSON.parse(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
      // The library is already decompressed. Send it as JSON and let the viewer assemble the page.
      const library = `<script type="text/plain" id="biblioteca" data-forma="json">${JSON.stringify({ css: p.css, modulos: p.modulos }).replace(/</g, '\\u003c')}<\/script>`;
      frame.srcdoc = p.viewer.split(p.marcador).join(library);
      container.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (e) {
      console.error(TEXTOS.show.erroNoConsole, e);
      loaded = false;
      container.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      button.textContent = TEXTOS.show.abrir;
      // Display a single message even when the user retries.
      if (!button.parentElement.querySelector('.erro-show')) button.insertAdjacentHTML('afterend', `<p class="vazio erro-show">${TEXTOS.show.naoAbriu}</p>`);
    }
  });
})();
