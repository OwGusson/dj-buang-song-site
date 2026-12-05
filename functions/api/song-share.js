import { fileKey, getAdmin, json, readLimitedText, readSongs } from '../_lib/security.js';

const unavailable = () => json({ error: 'Private song link unavailable.' }, 404);
const safeHeaders = {
  'Cache-Control': 'no-store, private',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
};
const tokenHash = async (token) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))].map(v => v.toString(16).padStart(2, '0')).join('');
function jsonPrivate(body, status = 200) { return json(body, status); }
function mediaKey(value, origin) {
  if (!value) return null;
  try {
    const source = new URL(value, origin);
    if (!['https://dj-buang.com', 'https://www.dj-buang.com', origin].includes(source.origin)) return null;
    return fileKey(source.href, source.origin);
  } catch { return null; }
}
async function activeShare(env, token) {
  if (!/^[a-f0-9]{64}$/.test(token || '')) return null;
  const hash = await tokenHash(token);
  const object = await env.FILES.get(`data/song-shares/${hash}.json`);
  if (!object) return null;
  const record = await object.json();
  if (record.revoked || (record.expiresAt && Date.parse(record.expiresAt) <= Date.now())) return null;
  const song = (await readSongs(env)).find(value => value.id === record.songId);
  if (!song || song.visibility !== 'private' || !song.audioUrl) return null;
  return { hash, record, song };
}

async function streamAsset(context, share, asset) {
  const { song } = share;
  const key = mediaKey(asset === 'cover' ? song.coverUrl : song.audioUrl, new URL(context.request.url).origin);
  if (!key || (asset === 'cover' && !song.coverUrl)) return unavailable();
  const object = await context.env.FILES.get(key, { range: context.request.headers });
  if (!object) return unavailable();
  const type = object.httpMetadata?.contentType || '';
  const audioTypes = /^audio\/(mpeg|wav|x-wav|flac|x-flac|ogg|mp4)$/;
  const imageTypes = /^image\/(jpeg|png|webp)$/;
  if (!(asset === 'cover' ? imageTypes : audioTypes).test(type)) return unavailable();
  const headers = new Headers(safeHeaders);
  headers.set('Content-Type', type);
  headers.set('Content-Disposition', asset === 'download' ? `attachment; filename*=UTF-8''${encodeURIComponent(song.title.replace(/[\r\n]/g, ''))}.${type.includes('mpeg') ? 'mp3' : type.includes('mp4') ? 'm4a' : 'audio'}` : 'inline');
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Length', String(object.range ? object.range.length : object.size));
  if (object.range) headers.set('Content-Range', `bytes ${object.range.offset}-${object.range.offset + object.range.length - 1}/${object.size}`);
  return new Response(object.body, { status: object.range ? 206 : 200, headers });
}

export async function onRequest(context) {
  try {
    const url = new URL(context.request.url);
    if (context.request.method === 'POST') {
      const origin = context.request.headers.get('Origin');
      if (origin && origin !== url.origin) return jsonPrivate({ error: 'Forbidden origin' }, 403);
      const admin = context.data?.admin || await getAdmin(context);
      if (!admin) return jsonPrivate({ error: 'Administrator sign-in required.' }, 401);
      let body;
      try { body = JSON.parse(await readLimitedText(context.request, 2048)); } catch { return jsonPrivate({ error: 'Invalid request.' }, 400); }
      if (!['create', 'revoke'].includes(body.action) || !/^[\w-]{1,100}$/.test(body.id || '')) return jsonPrivate({ error: 'Invalid request.' }, 400);
      const songs = await readSongs(context.env);
      const song = songs.find(value => value.id === body.id);
      if (!song) return jsonPrivate({ error: 'Song not found.' }, 404);
      const registryKey = `data/song-shares/by-song/${song.id}.json`;
      const currentObject = await context.env.FILES.get(registryKey);
      const current = currentObject ? await currentObject.json() : null;
      if (body.action === 'revoke') {
        if (current?.hash) await context.env.FILES.delete(`data/song-shares/${current.hash}.json`);
        await context.env.FILES.delete(registryKey);
        return jsonPrivate({ active: false });
      }
      if (song.visibility !== 'private') return jsonPrivate({ error: 'Change the song to private before creating a private link.' }, 409);
      const key = mediaKey(song.audioUrl, url.origin);
      if (!key || !await context.env.FILES.head(key)) return jsonPrivate({ error: 'Add a playable audio file before creating a link.' }, 409);
      if (current?.hash) await context.env.FILES.delete(`data/song-shares/${current.hash}.json`);
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      const token = [...bytes].map(v => v.toString(16).padStart(2, '0')).join('');
      const hash = await tokenHash(token);
      const record = { songId: song.id, createdAt: new Date().toISOString() };
      await context.env.FILES.put(`data/song-shares/${hash}.json`, JSON.stringify(record), { httpMetadata: { contentType: 'application/json' } });
      await context.env.FILES.put(registryKey, JSON.stringify({ hash, createdAt: record.createdAt }), { httpMetadata: { contentType: 'application/json' } });
      return jsonPrivate({ active: true, url: `${url.origin}/private-song.html?token=${token}` });
    }
    if (context.request.method !== 'GET' && context.request.method !== 'HEAD') return jsonPrivate({ error: 'Method not allowed.' }, 405);
    const token = url.searchParams.get('token');
    if (token) {
      const share = await activeShare(context.env, token);
      if (!share) return unavailable();
      const asset = url.searchParams.get('asset') || 'info';
      if (['audio', 'cover', 'download'].includes(asset)) return streamAsset(context, share, asset);
      if (asset !== 'info') return unavailable();
      const coverKey = mediaKey(share.song.coverUrl, url.origin);
      return jsonPrivate({ title: share.song.title, artist: share.song.artist || 'DJ-Buang', cover: coverKey ? `/api/song-share?token=${token}&asset=cover` : null, audio: `/api/song-share?token=${token}&asset=audio`, download: `/api/song-share?token=${token}&asset=download` });
    }
    const id = url.searchParams.get('id');
    if (!id) return unavailable();
    const admin = await getAdmin(context);
    if (!admin) return jsonPrivate({ error: 'Administrator sign-in required.' }, 401);
    const index = await context.env.FILES.get(`data/song-shares/by-song/${id}.json`);
    if (!index) return jsonPrivate({ active: false });
    const entry = await index.json();
    const song = (await readSongs(context.env)).find(value => value.id === id && value.visibility === 'private');
    const link = entry.hash ? await context.env.FILES.get(`data/song-shares/${entry.hash}.json`) : null;
    return jsonPrivate({ active: Boolean(song && link), createdAt: entry.createdAt || null });
  } catch { return jsonPrivate({ error: 'Private song link temporarily unavailable.' }, 503); }
}
