import {trackStudioSession,stopStudioSession} from './studio-session-ui';
import {renderStudioMerch} from './studio-merch';
import { renderStudioAnalytics } from './studio-analytics';
import { renderStudioAlbum } from './studio-albums';
import { renderStudioConversations, studioConversationCounts } from './studio-conversations';
import { contactConfiguration } from './listener';
import { mountTurnstile } from './turnstile';
import { supabase } from '../supabase';
import { apiFetch, verifyAdmin } from '../adminAuth';
import { authenticatorQrDataUrl } from '../authenticatorQr';
import { catalog, inbox, saveSong, deleteSong, updateInbox, uploadFile, privateSongShareStatus, privateSongShare } from './data';

export function createStudio({modal,esc,toast,onCatalog}) {
 const content=document.querySelector('#modal-content');
 const dialog=document.querySelector('#modal');
 const artworkUrls=new Set();
 const releaseArtwork=()=>{for(const url of artworkUrls)URL.revokeObjectURL(url);artworkUrls.clear();};
 async function loadArtwork(panel){for(const image of panel.querySelectorAll('[data-studio-cover]')){try{const source=new URL(image.dataset.studioCover,location.origin);if(![location.origin,'https://dj-buang.com','https://www.dj-buang.com'].includes(source.origin)||!source.pathname.startsWith('/files/'))continue;const response=await apiFetch(source.pathname+source.search);if(!response.ok)continue;const blob=await response.blob();if(!blob.type.startsWith('image/')||!image.isConnected)continue;const url=URL.createObjectURL(blob);artworkUrls.add(url);image.src=url;}catch{/* Keep the brand placeholder when artwork is unavailable. */}}}
 let authenticated=false, epoch=0, tab='songs', state=null, factor=null, loginCaptcha=null;
 const clear=()=>{releaseArtwork();epoch++;authenticated=false;state=null;factor=null;content.onchange=null;if(dialog.dataset.studio==='true'){dialog.close();content.replaceChildren();delete dialog.dataset.studio;}onCatalog();};
 supabase.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')clear();});
 const show=html=>{modal(html);dialog.dataset.studio='true';};
 async function run(button, action) {
   button.disabled=true;
   try {await action();}catch(error){toast(error.message||'The action could not be completed.');}finally{button.disabled=false;}
 }
 async function authenticate(){
   const response=await apiFetch('/api/session');
   if(!response.ok)throw new Error('Sign in with your administrator account.');
   const access=await response.json();
   if(access.authenticated){trackStudioSession(access);authenticated=true;return true;}
   if(access.reauthRequired){
    const started=await apiFetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    if(!started.ok)throw Error('Your Studio session expired. Sign in again.');
    trackStudioSession(await started.json());authenticated=true;return true;
   }
   const {data,error}=await supabase.auth.mfa.listFactors();if(error)throw error;
   const verified=data.totp.find(f=>f.status==='verified');
   if(verified){factor={id:verified.id};return false;}
   for(const f of data.all.filter(f=>f.factor_type==='totp'&&f.status==='unverified')){const {error}=await supabase.auth.mfa.unenroll({factorId:f.id});if(error)throw error;}
   const result=await supabase.auth.mfa.enroll({factorType:'totp',friendlyName:'DJ-Buang admin'});
   if(result.error)throw result.error;factor={id:result.data.id,qr:authenticatorQrDataUrl(result.data.totp.qr_code),secret:result.data.totp.secret};return false;
 }
 function mfa(){
   show(`<div class="eyebrow">SECURE STUDIO · SECOND STEP</div><h2>Verify it’s you.</h2>${factor.qr?`<p>Scan this QR code with Google Authenticator or another authenticator app.</p><img class="mfa-qr" src="${esc(factor.qr)}" alt="Authenticator enrollment QR code"><details><summary>Can’t scan the code?</summary><p>Enter this setup key manually in your authenticator app:</p><code>${esc(factor.secret)}</code></details>`:'<p>Enter the six-digit code from your authenticator app.</p>'}<form id="mfa-form"><label class="field">Authenticator code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label><label class="field studio-remember"><span><input type="checkbox" name="rememberDevice"> Remember this device for 7 days</span><small>Use only on your own device. You’ll still need your email and password after Studio signs out.</small></label><p role="alert" id="auth-error"></p><button class="primary">Verify and open studio →</button></form>`);
   content.querySelector('form').onsubmit=event=>{event.preventDefault();const form=event.currentTarget;run(form.querySelector('button'),async()=>{const {error}=await supabase.auth.mfa.challengeAndVerify({factorId:factor.id,code:form.elements.code.value});if(error){content.querySelector('#auth-error').textContent='That code could not be verified. Try a fresh code.';return;}form.elements.code.value='';const started=await apiFetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rememberDevice:form.elements.rememberDevice.checked})});if(!started.ok)throw Error((await started.json()).error||'Studio sign-in could not finish.');trackStudioSession(await started.json());await verifyAdmin();authenticated=true;factor=null;await load();});};
 }
 async function login(){
   show('<div class="eyebrow">DJ-BUANG · SECURE STUDIO</div><h2>Welcome back.</h2><p>Sign in to manage songs, requests, and messages.</p><form id="login-form"><label class="field">Administrator email<input name="email" type="email" autocomplete="username" required></label><label class="field">Password<input name="password" type="password" autocomplete="current-password" required></label><p id="auth-error" role="alert"></p><button class="primary">Continue →</button></form><p><a href="/studio/classic">Account recovery and classic tools ↗</a></p>');
   let captchaRequired=false;
   const loginForm=content.querySelector('form'),submit=loginForm.querySelector('button');submit.disabled=true;
   try{const config=await contactConfiguration();captchaRequired=config.authCaptchaEnabled;if(captchaRequired){const holder=document.createElement('div');loginForm.insertBefore(holder,content.querySelector('#auth-error'));loginCaptcha=await mountTurnstile(holder,config.siteKey);}}catch{content.querySelector('#auth-error').textContent='Bot verification configuration could not load. Sign-in may be unavailable.';}finally{submit.disabled=false;}
   loginForm.onsubmit=event=>{event.preventDefault();const form=event.currentTarget;run(form.querySelector('button'),async()=>{const options=captchaRequired?{captchaToken:loginCaptcha?.token()}:undefined;const {error}=await supabase.auth.signInWithPassword({email:form.elements.email.value,password:form.elements.password.value,options});loginCaptcha?.reset();form.elements.password.value='';if(error){content.querySelector('#auth-error').textContent='Sign-in failed. Check your email, password, and bot verification.';return;}try{if(await authenticate())await load();else mfa();}catch(error){await supabase.auth.signOut({scope:'local'});await login();content.querySelector('#auth-error').textContent=error.message;}});};
 }
 async function load(){
   await verifyAdmin();const requestEpoch=epoch;
   const [songs,data,threadCounts]=await Promise.all([catalog(),inbox(),studioConversationCounts().catch(()=>null)]);
   if(requestEpoch!==epoch||!authenticated)return;
   state={songs,...data,threadCounts};onCatalog();render();
 }
 const date=value=>new Date(value).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'});
 function render(){
   if(!state||!authenticated)return;
   const counts={songs:state.songs.length,requests:state.threadCounts?.request,messages:state.threadCounts?.message};
   show(`<div class="studio-head"><div><div class="eyebrow">DJ-BUANG · STUDIO</div><h2>Your Studio.</h2></div><div class="studio-signout"><button class="text-button" id="forget-device">Forget this device & sign out</button><button class="outline" id="signout">Sign out</button></div></div>${import.meta.env.DEV?'<p class="studio-note">Development preview · Saving is disabled. Inbox reads use your existing administrator access.</p>':''}<div class="studio-nav" role="group" aria-label="Studio sections">${['songs','albums','requests','messages','merch','analytics'].map(t=>`<button class="${tab===t?'active':''}" data-tab="${t}">${t==='merch'?'Merch interest':t[0].toUpperCase()+t.slice(1)}${counts[t]!==undefined?` <span>${counts[t]}</span>`:''}</button>`).join('')}</div><label class="studio-section-picker">Studio section<select id="studio-section">${['songs','albums','requests','messages','merch','analytics'].map(t=>`<option value="${t}" ${tab===t?'selected':''}>${t==='merch'?'Merch interest':t[0].toUpperCase()+t.slice(1)}${counts[t]!==undefined?` (${counts[t]})`:''}</option>`).join('')}</select></label><div id="studio-panel"></div><div class="studio-bottom"><button class="text-button" id="studio-refresh">Refresh ↻</button><a href="/studio/classic">Classic admin tools ↗</a><p>PayPal privacy check passed. Support payments are held until launch.</p></div>`);
   dialog.classList.add('studio-dialog');
   releaseArtwork();
   content.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>{tab=button.dataset.tab;render();});
   content.querySelector('#studio-section').onchange=event=>{tab=event.target.value;render();};
   const signout=forget=>async()=>{const response=await apiFetch('/api/session'+(forget?'?forget=1':''),{method:'DELETE'});if(!response.ok)throw Error('Sign-out could not complete. Try again.');stopStudioSession();const {error}=await supabase.auth.signOut({scope:'local'});if(error)throw error;clear();toast(forget?'Device forgotten. Signed out.':'Signed out.');};
   content.querySelector('#signout').onclick=event=>run(event.currentTarget,signout(false));
   content.querySelector('#forget-device').onclick=event=>run(event.currentTarget,signout(true));
   content.querySelector('#studio-refresh').onclick=event=>run(event.currentTarget,load);
   if(tab==='songs')renderSongs();else if(tab==='albums')renderStudioAlbum(content.querySelector('#studio-panel'),{songs:state.songs,esc,toast,onSaved:load,editSong});else if(tab==='requests'||tab==='messages')renderStudioConversations(content.querySelector('#studio-panel'),{toast,songs:state.songs,kind:tab==='requests'?'request':'message',historyCount:state[tab].length,openHistory:renderInbox});else if(tab==='merch')renderStudioMerch(content.querySelector('#studio-panel'),{esc});else if(tab==='analytics')renderAnalytics();else renderInbox();
 }
 function renderSongs(){
   const panel=content.querySelector('#studio-panel');
   panel.innerHTML=`<div class="studio-tools"><label class="search"><input type="search" id="studio-search" aria-label="Search studio songs" placeholder="Find a song…"></label><button class="primary" id="new-song">Add a song +</button></div><p class="studio-help">Downloads are allowed unless switched off. Private songs and drafts stay protected by administrator sign-in.</p><div id="studio-songs"></div>`;
   const draw=()=>{releaseArtwork();const term=panel.querySelector('input').value.toLowerCase();panel.querySelector('#studio-songs').innerHTML=state.songs.filter(s=>`${s.title} ${s.artist}`.toLowerCase().includes(term)).map(s=>`<div class="studio-song"><img src="/logo-v2.png" data-studio-cover="${esc(s.coverUrl||'/logo-v2.png')}" alt=""><div><strong>${esc(s.title)}</strong><span>${esc(s.visibility||'private')} · ${esc(s.status||'published')}${s.featured?' · featured':''}</span></div><label class="download-toggle"><input type="checkbox" data-download="${esc(s.id)}" ${s.downloadable!==false?'checked':''}>Downloads</label><div class="studio-song-actions"><button class="outline" data-edit="${esc(s.id)}">Edit</button><button class="text-button danger-button" data-delete="${esc(s.id)}" aria-label="Delete ${esc(s.title)}">Delete</button></div></div>`).join('')||'<p>No songs found.</p>';panel.querySelectorAll('[data-studio-cover]').forEach(image=>{const source=new URL(image.dataset.studioCover,location.origin);if(!source.pathname.startsWith('/files/')){image.src=source.href;image.onerror=()=>{image.onerror=null;image.src='/logo-v2.png';};}});loadArtwork(panel);};draw();
   panel.querySelector('input').oninput=draw;panel.querySelector('#new-song').onclick=()=>editSong();
   panel.onclick=e=>{const button=e.target.closest('[data-edit]');if(button)editSong(state.songs.find(s=>s.id===button.dataset.edit));const remove=e.target.closest('[data-delete]');if(remove)confirmDeleteSong(state.songs.find(s=>s.id===remove.dataset.delete));};
   panel.onchange=e=>{if(!e.target.dataset.download)return;const checkbox=e.target,song=state.songs.find(s=>s.id===checkbox.dataset.download);run(checkbox,async()=>{try{await saveSong({id:song.id,downloadable:checkbox.checked});song.downloadable=checkbox.checked;onCatalog();toast('Download setting saved.');}catch(error){checkbox.checked=song.downloadable!==false;throw error;}});};
 }
 function confirmDeleteSong(song){
   if(!song)return;
   const panel=content.querySelector('#studio-panel');
   panel.innerHTML=`<button class="text-button" id="cancel-delete">← Keep song</button><h3>Delete “${esc(song.title)}”?</h3><p>This removes the song from your library and stops its player and sharing links from working. Its audio, artwork and catalog backup are retained for recovery.</p><p>Its past analytics stay stored, but will no longer appear in your Studio totals.</p><label class="field">Type DELETE to confirm<input id="delete-confirm" autocomplete="off" spellcheck="false"></label><p role="alert" id="delete-error"></p><button class="outline danger-button" id="confirm-delete" disabled>Delete song</button>`;
   panel.querySelector('#cancel-delete').onclick=renderSongs;
   const button=panel.querySelector('#confirm-delete');
   panel.querySelector('#delete-confirm').oninput=event=>{button.disabled=event.target.value!=='DELETE';};
   button.onclick=()=>run(button,async()=>{try{await deleteSong(song.id);toast('Song removed from the library.');await load();}catch(error){panel.querySelector('#delete-error').textContent=error.message;}});
 }
 function editSong(original){
   const song=original||{title:'',artist:'DJ-Buang',lyrics:'',visibility:'private',status:'draft',downloadable:true};
   content.querySelector('#studio-panel').innerHTML=`<button class="text-button" id="back-songs">← Back to songs</button><h3>${original?'Edit song':'Add a song'}</h3><form id="song-editor"><h4 class="editor-section-title">Song details</h4><div class="form-columns"><label class="field">Song title<input name="title" value="${esc(song.title)}" required maxlength="300"></label><label class="field">Artist<input name="artist" value="${esc(song.artist)}" required maxlength="300"></label></div><div class="form-columns"><label class="field">Album<select name="albumId"><option value="">Standalone song</option><option value="global-barangay" ${song.albumId==='global-barangay'?'selected':''}>Global Barangay</option></select></label><label class="field">Album track number<input name="albumTrackNumber" type="number" min="1" max="99" step="1" value="${esc(song.albumTrackNumber||'')}"></label></div><label class="field">Featured artists / credits<input name="credits" maxlength="600" value="${esc(song.credits||'')}"></label><p class="studio-help">Global Barangay stays protected by its release switch even if a track is marked public. Use private drafts while finishing the album.</p><label class="field">Requested by (public credit)<input name="requestedBy" value="${esc(song.requestedBy||'')}" maxlength="300" placeholder="Optional requester nickname"></label><p class="studio-help">Leave blank to omit the requester credit. Only add a requester’s nickname with their permission; private conversations and email addresses are never copied here automatically.</p><h4 class="editor-section-title">Audio & artwork</h4><div class="form-columns"><label class="field">Artwork (JPEG, PNG or WebP · up to 10 MB)<input name="cover" type="file" accept="image/jpeg,image/png,image/webp"></label><label class="field">Audio (up to 100 MB)<input name="audio" type="file" accept="audio/mpeg,audio/mp4,audio/wav,audio/x-wav,audio/flac,audio/ogg,.mp3,.m4a,.wav,.flac,.ogg"></label></div><h4 class="editor-section-title">Lyrics</h4><label class="field">Song lyrics<textarea name="lyrics" maxlength="80000">${esc(song.lyrics||'')}</textarea></label><h4 class="editor-section-title">Publishing & downloads</h4><div class="form-columns"><label class="field">Visibility<select name="visibility"><option value="private" ${song.visibility==='private'?'selected':''}>Private · administrator access</option><option value="public" ${song.visibility==='public'?'selected':''}>Public</option></select></label><label class="field">Publishing<select name="status">${['draft','published','hidden'].map(s=>`<option ${song.status===s?'selected':''}>${s}</option>`).join('')}</select></label></div><label class="field"><input type="checkbox" name="downloadable" ${song.downloadable!==false?'checked':''}>Allow song downloads</label><label class="field"><input type="checkbox" name="featured" ${song.featured?'checked':''}>Feature this song</label><p class="studio-help">Listening-only removes the download option. Streamed audio can still be captured. New songs start as private drafts.</p>${song.visibility==='private'&&song.id&&song.audioUrl?`<section class="private-share-tools"><h4 class="editor-section-title">Private listening & download link</h4><p class="studio-help">The song stays out of the public collection. Anyone with this link can listen, download, and pass it on. You can disable the link later, but downloaded copies can’t be recalled.</p><div id="private-share-controls" data-song-id="${esc(song.id)}"><p class="studio-help">Checking link status…</p></div></section>`:song.visibility==='private'&&song.id?`<p class="studio-help">Save the audio file first to create a private listening and download link.</p>`:''}<p role="alert" id="song-error"></p><button class="primary">Save song →</button></form>`;
   content.querySelector('#back-songs').onclick=renderSongs;
   const shareControls=content.querySelector('#private-share-controls');
   if(shareControls){
    const songId=shareControls.dataset.songId;
    const drawShare=({active,url=null})=>{
     shareControls.innerHTML=url?'<label class="field">Private share link<input id="private-share-url" readonly></label><div class="studio-song-actions"><button type="button" class="outline" id="private-share-copy">Copy link</button><button type="button" class="text-button" id="private-share-revoke">Disable link</button></div><p class="studio-help">Copy this link now. For security, Studio only shows the generated link once; if you lose it, create a replacement.</p>':active?'<p class="studio-help">A private link is active. Creating a replacement will disable the old one.</p><div class="studio-song-actions"><button type="button" class="outline" id="private-share-create">Create a replacement link</button><button type="button" class="text-button" id="private-share-revoke">Disable link</button></div>':'<button type="button" class="outline" id="private-share-create">Create private download link</button>';
     if(url)shareControls.querySelector('#private-share-url').value=url;
    };
    privateSongShareStatus(songId).then(drawShare).catch(()=>{shareControls.innerHTML='<p class="studio-help" role="status">Link status is temporarily unavailable. Save the song and reopen this panel to try again.</p>';});
    shareControls.onclick=event=>{const button=event.target.closest('button');if(!button)return;run(button,async()=>{
     if(button.id==='private-share-create'){
      const status=await privateSongShareStatus(songId);
      if(status.active&&!confirm('Create a replacement link? The previous link will stop working.'))return;
      const result=await privateSongShare('create',songId);drawShare({active:true,url:result.url});toast('Private download link created.');return;
     }
     if(button.id==='private-share-revoke'){
      if(!confirm('Disable this private link? Anyone who downloaded the song already will keep their copy.'))return;
      await privateSongShare('revoke',songId);drawShare({active:false});toast('Private link disabled.');return;
     }
     if(button.id==='private-share-copy'){
      const field=shareControls.querySelector('#private-share-url');
      try{await navigator.clipboard.writeText(field.value);toast('Private link copied.');}catch{field.focus();field.select();toast('Link selected. Copy it to share.');}
     }
    });};
   }
   content.querySelector('#song-editor').onsubmit=event=>{event.preventDefault();const form=event.currentTarget;run(form.querySelector('button[type=submit]')||form.querySelector('button'),async()=>{try{const f=form.elements;const next={id:song.id||`song-${crypto.randomUUID()}`,title:f.title.value.trim(),artist:f.artist.value.trim(),albumId:f.albumId.value,albumTrackNumber:f.albumId.value&&f.albumTrackNumber.value?Number(f.albumTrackNumber.value):null,credits:f.credits.value.trim(),requestedBy:f.requestedBy.value.trim(),lyrics:f.lyrics.value,visibility:f.visibility.value,status:f.status.value,featured:f.featured.checked,downloadable:f.downloadable.checked,createdAt:song.createdAt||new Date().toISOString(),coverUrl:song.coverUrl||'',audioUrl:song.audioUrl||''};if(!next.coverUrl&&next.albumId==='global-barangay')next.coverUrl=new URL('/global-barangay-cover.png',location.origin).href;if(f.cover.files[0])next.coverUrl=await uploadFile(f.cover.files[0]);if(f.audio.files[0])next.audioUrl=await uploadFile(f.audio.files[0]);if(next.status==='published'&&!next.audioUrl)throw new Error('Add an audio file before publishing.');await saveSong(next);toast('Song saved.');await load();}catch(error){content.querySelector('#song-error').textContent=error.message;}});};
 }
 function renderInbox(){
   const request=tab==='requests',rows=request?state.requests:state.messages;
   const panel=content.querySelector('#studio-panel');
   panel.innerHTML=`<button class="text-button" id="current-inbox">← Current ${request?'requests':'messages'}</button><div class="studio-tools"><h3>Older ${request?'song requests':'private messages'}</h3><label class="field compact">Show<select id="inbox-filter"><option value="all">All</option><option value="open">${request?'Pending':'Unread'}</option><option value="done">${request?'Done':'Read'}</option></select></label></div><div id="inbox-list"></div>`;
   panel.querySelector('#current-inbox').onclick=render;
   const draw=()=>{const filter=panel.querySelector('select').value;const filtered=rows.filter(r=>filter==='all'||(filter==='open'?r.status===(request?'pending':'new'):r.status===(request?'done':'read')));panel.querySelector('#inbox-list').innerHTML=filtered.map(r=>`<article class="inbox-card"><div class="inbox-heading"><h3>${esc(request?r.song_name:r.sender_name)}</h3><span class="status-tag">${esc(r.status)}</span></div><p class="inbox-meta">${esc(request?r.requester_name:r.sender_name)} · ${esc(date(r.created_at))}${request?` · ${esc(r.delivery||'public')} delivery`:''}</p><p class="inbox-body">${esc(request?r.details:r.message)}</p><p class="inbox-meta">Reply contact: ${esc(request?r.email:r.sender_email)||'Not provided'}</p>${request?`<label class="field">Link finished song<select data-link="${r.id}"><option value="">No song linked</option>${state.songs.map(s=>`<option value="${esc(s.id)}" ${r.linked_song_id===s.id?'selected':''}>${esc(s.title)}${s.visibility==='private'?' (private)':''}</option>`).join('')}</select></label>`:''}<button class="outline" data-status="${r.id}">${r.status===(request?'pending':'new')?(request?'Mark done':'Mark read'):(request?'Mark pending':'Mark unread')}</button></article>`).join('')||'<p class="empty-state">Nothing here yet. You’re all caught up.</p>';};draw();
   panel.querySelector('#inbox-filter').onchange=draw;
   panel.onclick=e=>{const b=e.target.closest('[data-status]');if(!b)return;const row=rows.find(r=>String(r.id)===b.dataset.status);run(b,async()=>{const status=row.status===(request?'pending':'new')?(request?'done':'read'):(request?'pending':'new');await updateInbox(request?'song_requests':'private_messages',row.id,{status});row.status=status;render();toast('Status updated.');});};
   panel.onchange=e=>{if(!e.target.dataset.link)return;const select=e.target,row=rows.find(r=>String(r.id)===select.dataset.link);run(select,async()=>{try{const linked_song_id=select.value,status=linked_song_id?'done':'pending';await updateInbox('song_requests',row.id,{linked_song_id,status});Object.assign(row,{linked_song_id,status});render();toast('Request updated. Linking does not change a song’s visibility.');}catch(error){select.value=row.linked_song_id||'';throw error;}});};
 }
 function renderAnalytics(){
   renderStudioAnalytics(content.querySelector('#studio-panel'),{songs:state.songs,totals:state.analytics,esc});
 }
 window.addEventListener('studio-session-expired',()=>{clear();login();toast('Studio signed out. Please sign in again.');});
 dialog.addEventListener('close',()=>{if(dialog.open)return;dialog.classList.remove('studio-dialog');delete dialog.dataset.studio;factor=null;content.replaceChildren();content.onchange=null;});
 return {async open(){dialog.classList.remove('studio-dialog');try{if(await authenticate())await load();else mfa();}catch{login();}},clear};
}
