'use strict';

// A chave fica somente no ambiente do Vercel; nunca é enviada ao navegador.
const MAX_QUERY = 100;
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 12;
const hits = new Map();

function rateLimited(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') || req.socket?.remoteAddress || 'desconhecido';
  const now = Date.now();
  const item = hits.get(ip) || { start: now, count: 0 };
  if (now - item.start >= WINDOW_MS) {
    item.start = now;
    item.count = 0;
  }
  item.count += 1;
  hits.set(ip, item);
  if (hits.size > 1000) {
    for (const [key, value] of hits) if (now - value.start >= WINDOW_MS) hits.delete(key);
  }
  return item.count > MAX_REQUESTS;
}

function json(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(status).json(body);
}

module.exports = async function youtubeSearch(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return json(res, 405, { error: 'Método não permitido.' });
  }
  if (rateLimited(req)) return json(res, 429, { error: 'Muitas pesquisas. Tente novamente em um minutinho.' });

  const raw = req.query?.q;
  const q = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  if (!q) return json(res, 400, { error: 'Digite o nome de uma música.' });
  if (q.length > MAX_QUERY) return json(res, 400, { error: 'A pesquisa é longa demais.' });

  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return json(res, 503, { error: 'A pesquisa do YouTube ainda não foi configurada.' });

  const params = new URLSearchParams({
    part: 'snippet',
    key,
    q,
    type: 'video',
    maxResults: '10',
    videoEmbeddable: 'true',
    safeSearch: 'strict',
  });
  const url = `https://www.googleapis.com/youtube/v3/search?${params}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      // Não registra a URL nem a resposta: a chave nunca pode aparecer nos logs.
      console.error('YouTube search upstream error:', response.status);
      return json(res, response.status === 429 ? 429 : 502, {
        error: response.status === 429 ? 'O limite da API foi atingido. Tente mais tarde.' : 'Não foi possível pesquisar agora. Tente novamente.',
      });
    }

    const items = (Array.isArray(data.items) ? data.items : [])
      .map(item => ({
        videoId: item?.id?.videoId,
        title: item?.snippet?.title,
        channelTitle: item?.snippet?.channelTitle,
      }))
      .filter(item => typeof item.videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(item.videoId) && typeof item.title === 'string');

    return json(res, 200, {
      items: items.map(item => ({
        videoId: item.videoId,
        title: item.title,
        channelTitle: typeof item.channelTitle === 'string' ? item.channelTitle : '',
      })),
    });
  } catch (error) {
    console.error('YouTube search request failed:', error?.name || 'error');
    return json(res, 502, { error: 'Não foi possível falar com o YouTube. Tente novamente.' });
  } finally {
    clearTimeout(timeout);
  }
};
