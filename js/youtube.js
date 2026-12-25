(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const button = $('bYoutube'), modal = $('ytModal');
  if (!button || !modal) return;

  const form = $('ytForm'), input = $('ytQuery'), search = $('ytSearch');
  const status = $('ytStatus'), results = $('ytResults'), player = $('ytPlayer'), stop = $('ytStop');
  const closeButton = $('ytClose');
  let lastFocus = null, controller = null, sequence = 0;

  function message(text, error = false) {
    status.textContent = text || '';
    status.classList.toggle('err', error);
  }

  function stopPlayer() {
    player.replaceChildren();
    player.hidden = true;
    stop.hidden = true;
  }

  function open() {
    lastFocus = document.activeElement;
    modal.hidden = false;
    input.focus();
  }

  function close() {
    if (controller) controller.abort();
    modal.hidden = true;
    stopPlayer();
    results.replaceChildren();
    message('');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  function play(item) {
    if (!item || !/^[A-Za-z0-9_-]{11}$/.test(item.videoId)) return;
    stopPlayer();
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube-nocookie.com/embed/${item.videoId}?autoplay=1&rel=0`;
    frame.title = item.title || 'Vídeo do YouTube';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    player.append(frame);
    player.hidden = false;
    stop.hidden = false;
    message(`Tocando: ${item.title}`);
    player.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function render(items) {
    results.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('li');
      empty.className = 'yt-empty';
      empty.textContent = 'Nenhum vídeo encontrado. Tente outro nome.';
      results.append(empty);
      return;
    }
    for (const item of items) {
      const li = document.createElement('li');
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'yt-result';
      choice.setAttribute('aria-label', `Reproduzir ${item.title}`);

      const image = document.createElement('img');
      image.src = `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`;
      image.alt = '';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';

      const info = document.createElement('span');
      info.className = 'yt-info';
      const title = document.createElement('b');
      title.textContent = item.title;
      const channel = document.createElement('small');
      channel.textContent = item.channelTitle || 'YouTube';
      info.append(title, channel);
      choice.append(image, info);
      choice.addEventListener('click', () => play(item));
      li.append(choice);
      results.append(li);
    }
  }

  async function searchYouTube(event) {
    event.preventDefault();
    const q = input.value.trim();
    if (!q) {
      message('Digite o nome de uma música.', true);
      input.focus();
      return;
    }
    if (controller) controller.abort();
    controller = new AbortController();
    const current = ++sequence;
    search.disabled = true;
    results.replaceChildren();
    stopPlayer();
    message('Procurando no YouTube…');

    try {
      const response = await fetch(`/api/youtube-search?q=${encodeURIComponent(q)}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (current !== sequence) return;
      if (!response.ok) throw new Error(data.error || 'Não foi possível pesquisar.');
      const items = Array.isArray(data.items) ? data.items.filter(item => item && typeof item.videoId === 'string' && typeof item.title === 'string') : [];
      render(items);
      message(items.length ? `${items.length} vídeo(s) encontrado(s). Toque em um para reproduzir.` : 'Nenhum vídeo encontrado.');
    } catch (error) {
      if (current !== sequence || error?.name === 'AbortError') return;
      message(error?.message || 'Não foi possível pesquisar. Tente novamente.', true);
    } finally {
      if (current === sequence) search.disabled = false;
    }
  }

  button.addEventListener('click', open);
  closeButton.addEventListener('click', close);
  stop.addEventListener('click', () => { stopPlayer(); message('Música parada.'); });
  form.addEventListener('submit', searchYouTube);
  modal.addEventListener('click', event => { if (event.target === modal) close(); });
  modal.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    event.stopPropagation();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.hidden) close();
  });
})();
