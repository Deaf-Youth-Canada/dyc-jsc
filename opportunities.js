// Volunteer and job board on get-involved.html. Loaded after app.js (uses its lang).
// Postings come from the Google Sheet "DYC / JSC Website – Opportunities" in the
// "DYC / JSC Website Images" Drive folder. Rows with Show = Yes appear here; rows whose
// "Apply by" date has passed are hidden automatically. Edits show up within a few minutes.
(()=>{
const list=document.querySelector('#opportunity-list');
if(!list)return;
const SHEET='1-gFV9MCT410llVlzEAWJGeUBI7Ck_UQvDqP_n8908xI';
const style=document.createElement('style');
style.textContent=`.opportunity-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:20px;margin-top:28px}.opportunity-card{display:flex;flex-direction:column;gap:10px;padding:24px;border:1px solid var(--line);border-radius:14px;background:#fff}.opportunity-type{align-self:flex-start;padding:3px 10px;border-radius:999px;background:var(--light);color:var(--navy);font-size:.8rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase}.opportunity-type.paid{background:#fde8ea;color:var(--red)}.opportunity-card h3{margin:0;font-size:1.25rem;line-height:1.25;color:var(--navy)}.opportunity-card p{margin:0;color:var(--muted)}.opportunity-meta{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:.9rem;color:var(--muted)}.opportunity-meta span{white-space:nowrap}.opportunity-card .button{align-self:flex-start;margin-top:auto}.opportunity-empty{margin-top:24px;padding:22px 24px;border:1px dashed var(--line);border-radius:14px;color:var(--muted);max-width:780px}@media(prefers-color-scheme:dark){.opportunity-card{background:#151f33;border-color:#2b3954}.opportunity-card h3{color:#f1f4f9}.opportunity-type{background:#1f2c47;color:#f1f4f9}.opportunity-type.paid{background:#3a1d24;color:#ff8a93}}`;
document.head.append(style);
const say=(el,en,fr)=>{el.dataset.en=en;el.dataset.fr=fr;el.innerHTML=lang==='fr'?fr:en;return el};
const esc=t=>String(t||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const make=(tag,cls)=>{const el=document.createElement(tag);if(cls)el.className=cls;return el};
function parseCSV(text){const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++}else if(c==='"')quoted=false;else cell+=c}else if(c==='"')quoted=true;else if(c===','){row.push(cell);cell=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}else cell+=c}if(cell||row.length){row.push(cell);rows.push(row)}return rows}
function parseDate(t){t=String(t||'').trim();let m=t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return new Date(+m[1],m[2]-1,+m[3]);m=t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);if(m)return new Date(+m[3],m[1]-1,+m[2]);const d=new Date(t);return isNaN(d)?null:d}
const types={volunteer:['Volunteer','Bénévolat'],paid:['Paid','Rémunéré'],job:['Paid','Rémunéré'],board:['Board','Conseil'],committee:['Committee','Comité'],'camp staff':['Camp staff','Personnel du camp'],internship:['Internship','Stage']};
function applyHref(v){v=String(v||'').trim();if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))return'mailto:'+v;if(/^https?:\/\//i.test(v))return v;return''}
function empty(){list.replaceChildren(say(make('p','opportunity-empty'),'There are no open postings right now. New volunteer roles, committee seats and jobs will be listed here. You can still <a href="contact.html">contact us</a> about volunteering.','Il n’y a aucune offre pour le moment. Les nouveaux postes bénévoles, sièges de comité et emplois seront affichés ici. Vous pouvez quand même <a href="contact.html">nous joindre</a> au sujet du bénévolat.'))}
fetch(`https://docs.google.com/spreadsheets/d/${SHEET}/gviz/tq?tqx=out:csv`,{credentials:'omit',cache:'no-cache'}).then(r=>{if(!r.ok)throw r.status;return r.text()}).then(text=>{
 const rows=parseCSV(text);const head=(rows.shift()||[]).map(h=>h.toLowerCase());
 const col=name=>head.findIndex(h=>h.startsWith(name));
 const c={show:col('show'),type:col('type'),ten:col('title (english'),tfr:col('title (french'),den:col('description (english'),dfr:col('description (french'),loc:col('location'),time:col('time'),by:col('apply by'),apply:col('apply link')};
 const get=(r,k)=>c[k]>=0?String(r[c[k]]||'').trim():'';
 const today=new Date();today.setHours(0,0,0,0);
 const posts=rows.filter(r=>/^(yes|y|oui|true)$/i.test(get(r,'show'))&&get(r,'ten')).map(r=>({type:get(r,'type'),ten:get(r,'ten'),tfr:get(r,'tfr')||get(r,'ten'),den:get(r,'den'),dfr:get(r,'dfr')||get(r,'den'),loc:get(r,'loc'),time:get(r,'time'),by:parseDate(get(r,'by')),href:applyHref(get(r,'apply'))})).filter(p=>!p.by||p.by>=today).sort((a,b)=>(a.by||Infinity)-(b.by||Infinity));
 if(!posts.length)return empty();
 list.replaceChildren(...posts.map(p=>{const card=make('article','opportunity-card');const key=p.type.toLowerCase();const t=types[key]||[p.type||'Opportunity',p.type||'Occasion'];
  const tag=say(make('span','opportunity-type'+(key==='paid'||key==='job'?' paid':'')),esc(t[0]),esc(t[1]));
  card.append(tag,say(make('h3'),esc(p.ten),esc(p.tfr)));
  if(p.den)card.append(say(make('p'),esc(p.den),esc(p.dfr)));
  const meta=make('div','opportunity-meta');
  if(p.loc)meta.append(say(make('span'),'📍 '+esc(p.loc),'📍 '+esc(p.loc)));
  if(p.time)meta.append(say(make('span'),'⏱ '+esc(p.time),'⏱ '+esc(p.time)));
  if(p.by){const en=new Intl.DateTimeFormat('en-CA',{dateStyle:'long'}).format(p.by),fr=new Intl.DateTimeFormat('fr-CA',{dateStyle:'long'}).format(p.by);meta.append(say(make('span'),'Apply by '+en,'Postuler avant le '+fr))}
  if(meta.childElementCount)card.append(meta);
  const a=make('a','button red');a.href=p.href||'contact.html';if(/^https?:/i.test(a.href)&&p.href){a.target='_blank';a.rel='noopener noreferrer'}say(a,'Apply','Postuler');a.setAttribute('aria-label',(lang==='fr'?'Postuler : ':'Apply: ')+p.ten);card.append(a);return card}));
}).catch(empty);
})();
