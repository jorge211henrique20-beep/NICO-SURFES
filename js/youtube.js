(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const button = $('bYoutube'), modal = $('ytModal');
  if (!button || !modal) return;

  const form = $('ytForm'), input = $('ytQuery'), search = $('ytSearch');
  const status = $('ytStatus'), results = $('ytResults'), closeButton = $('ytClose');
  const dock = $('ytDock'), dockPlayer = $('ytDockPlayer'), dockTitle = $('ytDockTitle');
  const dockPause = $('ytDockPause'), dockStop = $('ytDockStop'), dockOpen = $('ytDockOpen');
  let lastFocus = null, controller = null, sequence = 0;
  let player = null, current = null, apiPromise = null;

  function message(text, error = false) {
    status.textContent = text || '';
    status.classList.toggle('err', error);
  }

  function setPaused(value) {
    if (dockPause) dockPause.textContent = value ? 'Retomar' : 'Pausar';
  }

  function clearPlayer() {
    if (player) {
      try { player.stopVideo(); } catch {}
      try { player.destroy(); } catch {}
    }
    player = null;
    current = null;
    if (dockPlayer) dockPlayer.replaceChildren();
    if (dock) dock.hidden = true;
    if (dockTitle) dockTitle.textContent = '';
    setPaused(false);
  }

  function loadYouTubeAPI() {
    if (window.YT && typeof window.YT.Player === 'function') return Promise.resolve();
    if (apiPromise) return apiPromise;
    apiPromise = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof previous === 'function') previous();
        resolve();
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        apiPromise = null;
        reject(new Error('Não foi possível carregar o player do YouTube.'));
      };
      document.head.append(script);
    });
    return apiPromise;
  }

  function open() {
    lastFocus = document.activeElement;
    modal.hidden = false;
    input.focus();
  }

  function close() {
    if (controller) controller.abort();
    modal.hidden = true;
    results.replaceChildren();
    message('');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  async function play(item) {
    if (!item || !/^[A-Za-z0-9_-]{11}$/.test(item.videoId)) return;
    close();
    clearPlayer();
    current = item;
    dock.hidden = false;
    dockTitle.textContent = item.title;
    setPaused(false);
    dockTitle.textContent = `Preparando: ${item.title}`;

    try {
      await loadYouTubeAPI();
      if (current !== item) return;
      dockPlayer.replaceChildren();
      const target = document.createElement('div');
      dockPlayer.append(target);
      const instance = new window.YT.Player(target, {
        videoId: item.videoId,
        playerVars: { autoplay: 1, rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onReady: event => {
            if (current !== item) return;
            event.target.playVideo();
            dockTitle.textContent = item.title;
          },
          onStateChange: event => {
            if (current !== item) return;
            setPaused(event.data === window.YT.PlayerState.PAUSED);
          },
          onError: () => {
            if (current !== item) return;
            dockTitle.textContent = 'Não foi possível reproduzir este vídeo.';
          },
        },
      });
      player = instance;
    } catch (error) {
      if (current !== item) return;
      clearPlayer();
      dock.hidden = false;
      dockTitle.textContent = error?.message || 'Não foi possível carregar o player.';
    }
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
    const currentSearch = ++sequence;
    search.disabled = true;
    results.replaceChildren();
    message('Procurando no YouTube…');

    try {
      const response = await fetch(`/api/youtube-search?q=${encodeURIComponent(q)}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (currentSearch !== sequence) return;
      if (!response.ok) throw new Error(data.error || 'Não foi possível pesquisar.');
      const items = Array.isArray(data.items) ? data.items.filter(item => item && typeof item.videoId === 'string' && typeof item.title === 'string') : [];
      render(items);
      message(items.length ? `${items.length} vídeo(s) encontrado(s). Toque em um para reproduzir.` : 'Nenhum vídeo encontrado.');
    } catch (error) {
      if (currentSearch !== sequence || error?.name === 'AbortError') return;
      message(error?.message || 'Não foi possível pesquisar. Tente novamente.', true);
    } finally {
      if (currentSearch === sequence) search.disabled = false;
    }
  }

  button.addEventListener('click', open);
  dockOpen.addEventListener('click', open);
  closeButton.addEventListener('click', close);
  dockStop.addEventListener('click', () => {
    clearPlayer();
    message('Música parada.');
  });
  dockPause.addEventListener('click', () => {
    if (!player || !window.YT) return;
    const state = player.getPlayerState();
    if (state === window.YT.PlayerState.PAUSED) player.playVideo();
    else player.pauseVideo();
  });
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
