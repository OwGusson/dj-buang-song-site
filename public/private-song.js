const status = document.querySelector('#status');
const token = new URLSearchParams(location.search).get('token') || '';
if (!/^[a-f0-9]{64}$/.test(token)) {
  document.querySelector('#title').textContent = 'Private link unavailable';
  status.textContent = 'Ask the sender for a fresh link.';
  status.classList.add('error');
} else {
  const base = `/api/song-share?token=${encodeURIComponent(token)}`;
  try {
    const response = await fetch(base, { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) throw new Error();
    const song = await response.json();
    document.querySelector('#title').textContent = song.title;
    document.querySelector('#artist').textContent = song.artist;
    const audio = document.querySelector('#audio');
    audio.src = song.audio;
    audio.hidden = false;
    document.querySelector('#download').href = song.download;
    document.querySelector('#actions').hidden = false;
    if (song.cover) {
      const cover = document.querySelector('#cover');
      cover.src = song.cover;
      cover.hidden = false;
    }
    status.textContent = 'Press play to listen, or download the song to keep a copy.';
  } catch {
    document.querySelector('#title').textContent = 'Private link unavailable';
    status.textContent = 'This link may have been disabled. Ask the sender for a fresh link.';
    status.classList.add('error');
  }
}
