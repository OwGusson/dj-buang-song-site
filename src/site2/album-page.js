import { albumTracks } from './listening-model';

const durationLabel=seconds=>{const total=Math.round(seconds);return `${Math.floor(total/60)}:${String(total%60).padStart(2,'0')}`;};
export const albumPath = '/albums/global-barangay';
export const christmasAlbumPath = '/albums/lets-get-buang-this-christmas';
const christmasStores=[{label:'Spotify',url:'https://open.spotify.com/album/6Yn1azF6O9dr4S8aD4u6tp',note:'listing; playback not confirmed'},{label:'Apple Music',url:'https://music.apple.com/is/album/lets-get-buang-this-christmas-ep/6836538970',note:'preview available'},{label:'YouTube Music',url:'https://music.youtube.com/browse/MPREb_fZNfAue3wLV',note:'title track playback confirmed'},{label:'Amazon Music',url:'https://music.amazon.com/albums/B0HS66DX7Z',note:'sign-in required to test playback'}];
const streamingStores=[
  {key:'spotify',label:'Spotify',url:'https://open.spotify.com/album/6pY0KPjDlIDFhjSxupNkj2'},
  {key:'apple',label:'Apple Music',url:'https://music.apple.com/is/album/global-barangay/6830498338'},
  {key:'amazon',label:'Amazon Music',url:'https://music.amazon.com/albums/B0HQC67P54'},
  {key:'youtube',label:'YouTube Music',url:'https://music.youtube.com/search?q=Global+Barangay+DJ-Buang',search:true}
];
export function createAlbumPage({ getSongs, getRelease, getPreview=()=>false, getAlbum=()=>({status:'available'}), playAlbum, detail, esc }) {
  const main = document.querySelector('main');
  main.insertAdjacentHTML('beforeend', '<section id="album-page" class="album-page" aria-label="Global Barangay album"></section>');
  document.querySelector('nav a[href="#album"]').href = albumPath;
  document.querySelectorAll('nav a[data-christmas-link]').forEach(link=>link.href=christmasAlbumPath);
  document.querySelector('header .brand').href = '/';
  document.querySelector('#album-open').dataset.albumOpen = 'true';
  const announcement = document.createElement('section');
  announcement.className = 'release-announcement'; announcement.setAttribute('aria-label', 'Album announcement');
  main.querySelector('.brand-stage').before(announcement);
  function available() { return getRelease() && albumTracks(getSongs()).length > 0; }
  const streamingLinksMarkup=(settings,compact=false)=>{
    const configured=settings.links||{};
    const stores=streamingStores.map(store=>({...store,url:configured[store.key]||store.url,search:store.key==='youtube'&&!configured[store.key]}));
    const extra=Object.entries(configured).filter(([key,url])=>url&&!streamingStores.some(store=>store.key===key)).map(([label,url])=>({key:label,label,url,search:false}));
    return `<div class="${compact?'release-platform-links':'platform-links'}" aria-label="Global Barangay streaming platforms">${[...stores,...extra].map((store,index)=>`<a class="${compact?'release-platform-link':index===0?'primary':'outline'} stream-link" href="${esc(store.url)}" target="_blank" rel="noopener noreferrer"${store.search?' title="Search Global Barangay on YouTube Music"':''}>${esc(store.label)}${store.search?' · search':''} ↗</a>`).join('')}</div>`;
  };
  function christmasTracks(){return getSongs().filter(song=>song.albumId==='christmas-ep'&&song.visibility==='public'&&(!song.status||song.status==='published')).sort((a,b)=>(a.albumTrackNumber||999)-(b.albumTrackNumber||999));}
  function renderChristmas(){
    document.querySelector('#album-page').setAttribute('aria-label',"Let's Get Buang This Christmas EP");
    const tracks=christmasTracks(), total=tracks.reduce((sum,song)=>sum+(Number(song.durationSeconds)||0),0);
    announcement.hidden=false;announcement.innerHTML='<div class="release-announcement-main"><span class="release-announcement-copy"><b>LET’S GET BUANG THIS CHRISTMAS · OUT NOW</b><small>Listen to all five songs on DJ-Buang.com.</small></span><a href="'+christmasAlbumPath+'">Explore the EP ↗</a></div>';
    const links=christmasStores.map(store=>'<a class="outline stream-link" href="'+esc(store.url)+'" target="_blank" rel="noopener noreferrer">'+esc(store.label)+' ↗</a>').join('');
    const rows=tracks.map((song,index)=>'<article class="album-track"><button class="track-number" data-album-play="'+esc(song.id)+'" aria-label="Play '+esc(song.title)+'"><img class="album-track-art" src="'+esc(song.coverUrl)+'" alt="" loading="lazy">'+String(song.albumTrackNumber||index+1).padStart(2,'0')+' <span>▶</span></button><div><h3>'+esc(song.title)+'<span class="track-duration">'+durationLabel(song.durationSeconds)+'</span></h3><p>DJ-Buang</p></div><button class="queue-add" data-enqueue="'+esc(song.id)+'" aria-label="Play '+esc(song.title)+' next">＋</button><button class="text-button" data-album-details="'+esc(song.id)+'">Lyrics ↗</button></article>').join('');
    document.querySelector('#album-page').innerHTML='<a class="text-button" href="/#music">← Back to the collection</a><div class="album-page-hero christmas-album-hero"><img class="album-page-cover" src="/media/christmas-ep-cover.webp" alt="Let’s Get Buang This Christmas EP cover"><div><div class="eyebrow">DJ-BUANG · FIVE-TRACK EP · OUT NOW</div><h1 class="christmas-album-title">LET’S GET BUANG<br><span>THIS CHRISTMAS</span></h1><p class="album-tagline">Pasko, beats, and good company.</p><p>Five songs for the holiday season. Listen here on DJ-Buang.com, or visit the EP listings on your preferred platform.</p><p>'+tracks.length+' tracks · '+durationLabel(total)+' · DJ-Buang</p><div class="platform-links">'+links+'</div><p class="studio-help">Listen here, or open the EP in your preferred music app.</p><div class="album-launch-actions"><button class="outline website-listen-button" id="christmas-play-all">Play the EP ▶</button></div></div></div><div class="album-page-body"><section><div class="eyebrow">WEBSITE PLAYER</div><h2>The track list.</h2><div class="album-track-list">'+rows+'</div></section><aside class="album-story"><div class="eyebrow">DJ-BUANG · CHRISTMAS EP</div><h2>Let’s get Buang this Christmas.</h2><p>Five finished songs, ready for the holiday season. Play them in order or pick a favorite.</p><strong>Turn the Buang On!</strong></aside></div>';
    document.querySelector('#christmas-play-all')?.addEventListener('click',()=>playAlbum(tracks));
  }
  function render() {
    if(location.pathname===christmasAlbumPath){renderChristmas();return;}
    document.querySelector('#album-page').setAttribute('aria-label','Global Barangay album');
    const settings=getAlbum(), hidden=['draft','hidden'].includes(settings.status), platforms=settings.status==='platforms';

    const teaserCard=document.querySelector('#christmas-ep-teaser');
    const singleFeature=hidden||getPreview();
    if(teaserCard)teaserCard.hidden=singleFeature;
    document.querySelector('.release-showcase')?.classList.toggle('single-feature',singleFeature);
    const hero=document.querySelector('#album');hero.hidden=hidden;announcement.hidden=hidden;
    document.querySelector('nav a[href="'+albumPath+'"]').hidden=hidden;
    if(hidden){document.querySelector('#album-page').innerHTML='<a class="text-button" href="/#music">← Back to the collection</a><h1>Album unavailable</h1><p>This album is not currently available here.</p>';return;}
    if(platforms){
      const links=Object.entries(settings.links||{}).map(([name,url])=>`<a class="primary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc({spotify:'Spotify',apple:'Apple Music',youtube:'YouTube Music'}[name]||name)} ↗</a>`).join('');
      const list=(settings.tracks||[]).map((song,index)=>`<article class="album-track"><span>${String(song.albumTrackNumber||index+1).padStart(2,'0')}</span><div><h3>${esc(song.title)}</h3><p>${esc(song.artist||'DJ-Buang')}${song.credits?' · '+esc(song.credits):''}</p></div></article>`).join('');
      announcement.innerHTML=`<span><b>GLOBAL BARANGAY</b> · Listen on streaming platforms.</span><a href="${albumPath}">Explore the album ↗</a>`;
      document.querySelector('.hero-copy > .eyebrow').textContent='GLOBAL BARANGAY · ON STREAMING PLATFORMS';
      document.querySelector('.hero-foot span:last-child').textContent='ON STREAMING PLATFORMS';
      const primary=document.querySelector('.hero-actions > .primary');primary.href=albumPath;primary.textContent='Find streaming links ↗';
      document.querySelector('#album-page').innerHTML=`<a class="text-button" href="/#music">← Back to the collection</a><div class="album-page-hero"><img class="album-page-cover" src="${esc(settings.coverUrl||'/global-barangay-cover.png')}" alt="Global Barangay album cover"><div><div class="eyebrow">DJ-BUANG · THE ALBUM</div><h1>GLOBAL<br><span>BARANGAY</span></h1><p class="album-tagline">Two worlds. One sound.</p><p>${esc(settings.story||'')}</p><p>Listen on your favourite streaming platform. Website playback is currently unavailable.</p><div class="platform-links">${links}</div></div></div><h2>The track list.</h2>${list}`;return;
    }

    const tracks = available() ? albumTracks(getSongs()) : [], released = tracks.length > 0, localPreview=getPreview();
    const durationKnown=tracks.length>0&&tracks.every(song=>Number.isFinite(song.durationSeconds)&&song.durationSeconds>0);
    const totalSeconds=tracks.reduce((total,song)=>total+(song.durationSeconds||0),0);
    const releaseCopy = released ? localPreview
      ? '<div class="release-announcement-main"><span class="release-announcement-copy"><b>GLOBAL BARANGAY · PRIVATE ALBUM PREVIEW</b><small>Not published.</small></span></div>'
      : `<div class="release-announcement-main"><span class="release-announcement-copy"><b>GLOBAL BARANGAY IS OUT NOW</b><small>Choose a streaming platform.</small></span>${streamingLinksMarkup(settings,true)}<a class="website-listen-link" href="${albumPath}">Listen here ↗</a></div>`
      : '<div class="release-announcement-main"><span class="release-announcement-copy"><b>GLOBAL BARANGAY</b><small>The album is taking shape.</small></span><a href="'+albumPath+'">Explore the album ↗</a></div>';
    announcement.innerHTML = releaseCopy;
    document.querySelector('.hero-copy > .eyebrow').innerHTML = `<span class="signal"></span> ${released ? (localPreview ? 'PRIVATE ALBUM PREVIEW · NOT PUBLISHED' : 'GLOBAL BARANGAY · OUT NOW') : 'A NEW CHAPTER'}`;
    document.querySelector('.hero-foot span:last-child').textContent = released ? (localPreview ? 'PRIVATE PREVIEW' : 'OUT NOW') : 'COMING SOON';
    document.querySelector('#album-open').innerHTML = `${released ? 'Listen here' : 'Explore the album'} <span>↗</span>`;
    const primary = document.querySelector('.hero-actions > .primary');
    if(released&&!localPreview){primary.href=settings.links?.spotify||streamingStores[0].url;primary.target='_blank';primary.rel='noopener noreferrer';primary.textContent='Stream on Spotify ↗';}
    else{primary.href=released?albumPath:'#music';primary.removeAttribute('target');primary.removeAttribute('rel');primary.textContent=released?'Listen to Global Barangay ↗':'Explore the music ↘';}
    document.querySelector('#album-page').innerHTML = `<a class="text-button" href="/#music">← Back to the collection</a><div class="album-page-hero"><img class="album-page-cover" src="/global-barangay-cover.png" alt="Global Barangay — DJ-Buang album cover"><div><div class="eyebrow">DJ-BUANG · ${released ? (localPreview ? 'THE ALBUM · PRIVATE PREVIEW' : 'THE ALBUM · OUT NOW') : 'A NEW CHAPTER'}</div><h1>GLOBAL<br><span>BARANGAY</span></h1><p class="album-tagline">Two worlds. One sound.</p><p>A meeting point for the Philippines and Iceland. Different places, shared stories, and the PHIL-ICE spirit—brought together in one global barangay.</p>${released ? `<p>${tracks.length} tracks${durationKnown ? ` · ${durationLabel(totalSeconds)} total` : ''} · DJ-Buang</p>${localPreview?'':streamingLinksMarkup(settings)}<div class="album-launch-actions"><button class="outline website-listen-button" id="album-play-all">Listen here on DJ-Buang.com ▶</button></div>${localPreview?'':'<p class="studio-help">Prefer the website player? Pick any track below. The streaming links are above.</p>'}<p class="studio-help">Play in album order, or turn on shuffle in the player.</p>` : '<span class="coming-label">COMING OCTOBER 24</span><p>Global Barangay arrives here on October 24. The final track list, lyrics, and credits will appear with the release.</p>'}</div></div><div class="album-page-body"><section><div class="eyebrow">${released ? 'WEBSITE PLAYER' : 'THE COLLECTION IS TAKING SHAPE'}</div><h2>${released ? 'The track list.' : 'Your next replay is coming.'}</h2><div class="album-track-list">${released ? tracks.map((song, index) => `<article class="album-track"><button class="track-number" data-album-play="${esc(song.id)}" aria-label="Play ${esc(song.title)}"><img class="album-track-art" src="${esc(song.coverUrl||'/global-barangay-cover.png')}" alt="" loading="lazy">${String(song.albumTrackNumber || index + 1).padStart(2, '0')} <span>▶</span></button><div><h3>${esc(song.title)}${Number.isFinite(song.durationSeconds)&&song.durationSeconds>0 ? `<span class="track-duration" aria-label="Duration ${durationLabel(song.durationSeconds)}">${durationLabel(song.durationSeconds)}</span>` : ''}</h3><p>${esc(song.artist || 'DJ-Buang')}${song.credits ? ` · ${esc(song.credits)}` : ''}</p>${song.requestedBy?.trim() && !/^dj[\s-]*buang$/i.test(song.requestedBy.trim()) ? `<p class="song-requester">Requested by ${esc(song.requestedBy.trim())}</p>` : ''}</div><button class="queue-add" data-enqueue="${esc(song.id)}" aria-label="Play ${esc(song.title)} next">＋</button><button class="text-button" data-album-details="${esc(song.id)}">Lyrics & credits ↗</button></article>`).join('') : '<p class="album-empty">The songs are being finished. Nothing unreleased is available to stream or download here yet.</p>'}</div></section><aside class="album-story"><div class="eyebrow">BEHIND THE ALBUM</div><h2>A barangay,<br>without borders.</h2><p>Global Barangay connects the warm energy of the Philippines with the Icelandic side of DJ-Buang. It is a collection to listen to together, wherever you call home.</p><strong>Turn the Buang On!</strong></aside></div>`;
    if(settings.coverUrl){document.querySelector('#album-page .album-page-cover').src=settings.coverUrl;document.querySelector('.hero-art img').src=settings.coverUrl;}
    if(settings.story){const intro=document.querySelector('#album-page .album-tagline + p');if(intro)intro.textContent=settings.story;}

    document.querySelector('#album-play-all')?.addEventListener('click', () => playAlbum(tracks));
  }
  function route() {
    const active = location.pathname === albumPath || location.pathname === christmasAlbumPath;
    main.classList.toggle('album-view', active);
    document.title = location.pathname===christmasAlbumPath ? 'Let’s Get Buang This Christmas — DJ-Buang' : location.pathname===albumPath ? 'Global Barangay — DJ-Buang' : 'DJ-Buang — Turn the Buang On!';
  }
  function open(path=albumPath) {
    document.querySelector('#modal').close();
    if (location.pathname !== path) history.pushState(null, '', path);
    render(); route(); window.scrollTo({ top: 0, behavior: 'instant' });
    document.querySelector('#album-page h1').setAttribute('tabindex', '-1'); document.querySelector('#album-page h1').focus({ preventScroll: true });
  }
  document.addEventListener('click', event => {
    const albumLink = event.target.closest(`[data-album-open],a[href="${albumPath}"],a[href="${christmasAlbumPath}"]`);
    if (albumLink && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); open(albumLink.getAttribute('href')===christmasAlbumPath?christmasAlbumPath:albumPath); return; }
    const play = event.target.closest('[data-album-play]');
    if (play) { const tracks = location.pathname===christmasAlbumPath?christmasTracks():albumTracks(getSongs()); playAlbum(tracks, play.dataset.albumPlay); return; }
    const lyrics = event.target.closest('[data-album-details]');
    if (lyrics) { detail(getSongs().find(song => song.id === lyrics.dataset.albumDetails)); return; }
    const link = event.target.closest('a');
    if ((location.pathname === albumPath || location.pathname===christmasAlbumPath || link?.matches('header .brand')) && link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      const url = new URL(link.href);
      if (url.origin === location.origin && (url.pathname === '/' || ((url.pathname === albumPath || url.pathname===christmasAlbumPath) && url.hash))) {
        event.preventDefault(); history.pushState(null, '', '/' + url.hash); render(); route();
        document.querySelector('#modal').close();
        if (url.hash) document.getElementById(url.hash.slice(1))?.scrollIntoView(); else window.scrollTo({ top: 0 });
      }
    }
  });
  window.addEventListener('popstate',()=>{render();route();});
  render(); route();
  return { render, open, available };
}
