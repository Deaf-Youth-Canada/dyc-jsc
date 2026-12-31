// Memories albums. Loaded after app.js on memories.html; uses its lang, photoLinks and bindPhoto.
// Each subfolder of the shared Google Drive folder is an album (see scripts/sync_memories.py).
// The archive photos and any photos loose in the main folder make up the "More memories" album.
// app.js still adds data.photos to the grid, so the build leaves that list empty and uses data.loose.
(()=>{
const memoriesGrid=document.querySelector('.memories-grid');
if(!memoriesGrid)return;
const style=document.createElement('style');style.textContent=`.album-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:24px;margin-top:35px;scroll-margin-top:24px}.album-grid[hidden],.album-header[hidden],.memories-grid[hidden]{display:none}.album-card{display:block;position:relative;border-radius:14px;overflow:hidden;background:var(--navy);color:#fff;text-decoration:none;aspect-ratio:4/3}.album-card img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .3s}.album-card::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,32,57,0) 45%,rgba(20,32,57,.88) 100%)}.album-card:hover img,.album-card:focus-visible img{transform:scale(1.03)}.album-card:focus-visible{outline:3px solid var(--red);outline-offset:3px}.album-info{position:absolute;left:18px;right:18px;bottom:16px;z-index:1;display:flex;flex-direction:column;gap:4px}.album-name{font-size:1.3rem;line-height:1.2;font-weight:750}.album-info .album-count{font-size:.92rem;opacity:.85}.album-header{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px;margin-top:35px;scroll-margin-top:24px}.album-back{flex-basis:100%;color:var(--navy);font-weight:650;text-decoration:none}.album-back:hover{color:var(--red)}.album-title{margin:0;color:var(--navy)}.album-header .album-count{margin:0;color:var(--muted,#5b6475)}.album-header+.memories-grid{margin-top:20px}@media (prefers-reduced-motion:reduce){.album-card img{transition:none}.album-card:hover img{transform:none}}@media (prefers-color-scheme:dark){.album-title,.album-back{color:#f1f4f9}.album-card{background:#151f33}}`;document.head.append(style);
const archivePhotos=Array.from(memoriesGrid.querySelectorAll('a.memory-photo')).map(a=>({src:a.getAttribute('href')}));
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const say=(el,en,fr)=>{el.dataset.en=en;el.dataset.fr=fr;el.innerHTML=lang==='fr'?fr:en;return el};
const make=(tag,cls)=>{const el=document.createElement(tag);if(cls)el.className=cls;return el};
const driveOnly=list=>Array.isArray(list)?list.filter(p=>p&&typeof p.src==='string'&&/^assets\/drive-memories\/[A-Za-z0-9_-]+\.jpg$/.test(p.src)):[];
const slugify=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'album';
fetch('memories.json',{cache:'no-cache'}).then(r=>r.ok?r.json():{}).catch(()=>({})).then(data=>{
 const albums=[];
 (Array.isArray(data?.albums)?data.albums:[]).forEach(a=>{const[en,fr]=String(a?.name||'').split('|').map(x=>x.trim());const photos=driveOnly(a?.photos);if(!en||!photos.length)return;let slug=slugify(en);while(albums.some(b=>b.slug===slug))slug+='-2';albums.push({slug,en:esc(en),fr:esc(fr||en),photos})});
 const more=archivePhotos.concat(driveOnly(data?.loose));
 if(more.length)albums.push({slug:'more-memories',en:albums.length?'More memories':'DYC / JSC archive',fr:albums.length?'Plus de souvenirs':'Archives de DYC / JSC',photos:more});
 if(!albums.length)return;
 const total=albums.reduce((n,a)=>n+a.photos.length,0);
 const single=albums.length<2;
 document.querySelectorAll('.page-banner .page-lead').forEach(el=>single
  ?say(el,`Explore ${total} moments from the DYC / JSC photo archive. Select a photo to view it in full.`,`Découvrez ${total} moments des archives photo de DYC / JSC. Sélectionnez une photo pour la voir en entier.`)
  :say(el,`Explore ${total} moments in ${albums.length} albums. Choose an album, then select a photo to view it in full.`,`Découvrez ${total} moments dans ${albums.length} albums. Choisissez un album, puis sélectionnez une photo pour la voir en entier.`));
 // Album covers (the first photo by file name is the cover)
 const albumGrid=make('div','album-grid');albumGrid.setAttribute('role','list');
 albums.forEach(a=>{const card=make('a','album-card');card.href='#album-'+a.slug;card.setAttribute('role','listitem');const img=make('img');img.src=a.photos[0].src;img.alt='';img.decoding='async';const info=make('span','album-info');info.append(say(make('strong','album-name'),a.en,a.fr),say(make('span','album-count'),`${a.photos.length} photos`,`${a.photos.length} photos`));card.append(img,info);albumGrid.append(card)});
 // Header shown inside an album
 const header=make('div','album-header');header.hidden=true;const back=say(make('a','album-back'),'← All albums','← Tous les albums');back.href='#albums';const title=make('h2','album-title');const count=make('p','album-count');header.append(back,title,count);
 memoriesGrid.before(albumGrid,header);
 function fill(a){
  memoriesGrid.innerHTML='';
  a.photos.forEach((p,i)=>{const link=make('a','memory-photo');link.href=p.src;link.dataset.photoIndex=i;const img=make('img');img.src=p.src;img.loading='lazy';img.decoding='async';if(p.width&&p.height){img.width=p.width;img.height=p.height}
   const plain=t=>t.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&amp;/g,'&');
   const en=`${plain(a.en)} — photo ${i+1} of ${a.photos.length}`,fr=`${plain(a.fr)} — photo ${i+1} sur ${a.photos.length}`;img.setAttribute('data-alt-en',en);img.setAttribute('data-alt-fr',fr);img.alt=lang==='fr'?fr:en;
   const num=make('span');num.textContent=String(i+1).padStart(2,'0');link.append(img,num);memoriesGrid.append(link);bindPhoto(link)});
  photoLinks=Array.from(memoriesGrid.querySelectorAll('[data-photo-index]'));
 }
 function show(){
  const slug=(location.hash.match(/^#album-([a-z0-9-]+)$/)||[])[1];
  const a=single?albums[0]:albums.find(x=>x.slug===slug);
  if(!a){const wasOpen=!header.hidden;albumGrid.hidden=false;header.hidden=true;memoriesGrid.hidden=true;memoriesGrid.innerHTML='';photoLinks=[];if(wasOpen)albumGrid.scrollIntoView({block:'start'});return}
  fill(a);albumGrid.hidden=true;memoriesGrid.hidden=false;header.hidden=single;
  say(title,a.en,a.fr);say(count,`${a.photos.length} photos`,`${a.photos.length} photos`);
  if(!single&&slug)header.scrollIntoView({block:'start'});
 }
 if(single)albumGrid.remove();
 window.addEventListener('hashchange',show);show();
});
})();
