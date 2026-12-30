let DB=null, selected=null, favorites=JSON.parse(localStorage.getItem('davosFavs')||'[]');
const $=id=>document.getElementById(id);
const dateInput=$('date'), timeInput=$('time');
function zurichParts(d=new Date()){let p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d);return Object.fromEntries(p.filter(x=>x.type!=='literal').map(x=>[x.type,x.value]))}
function localDate(d=new Date()){let p=zurichParts(d);return p.year+'-'+p.month+'-'+p.day}
function localTime(d=new Date()){let p=zurichParts(d);return p.hour+':'+p.minute}
let now=new Date();dateInput.value=localDate(now);timeInput.value=localTime(now);
function seconds(t){let p=t.split(':').map(Number);return p[0]*3600+p[1]*60+(p[2]||0)}
function fmt(t){let m=Math.floor(seconds(t)/60)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
function serviceRuns(sid,ymd){let d=DB.calendar.find(x=>x.service_id===sid);let ex=DB.calendar_dates.find(x=>x.service_id===sid&&x.date===ymd);if(ex){if(String(ex.exception_type)==='1')return true;if(String(ex.exception_type)==='2')return false}if(!d||ymd<d.start_date||ymd>d.end_date)return false;let day=new Date(ymd+'T12:00:00').getDay();return d[['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][day]]==='1'}
function stopName(id){let s=DB.stops.find(x=>x[0]===id);return s?s[1]:id}
function stopIds(id){let n=stopName(id);return DB.stops.filter(s=>s[1]===n).map(s=>s[0])}
function routeName(id){let r=DB.routes.find(x=>x.route_id===id);return r?(r.route_short_name||r.agency_name):'?'}
function setTab(f){$('searchView').classList.toggle('hide',f);$('favView').classList.toggle('hide',!f);$('tabSearch').classList.toggle('active',!f);$('tabFav').classList.toggle('active',f);if(f)renderFav()}
$('tabSearch').onclick=()=>setTab(false);$('tabFav').onclick=()=>setTab(true);
function choose(id){selected=id;$('stopSearch').value=stopName(id);$('matches').innerHTML='';$('chosen').innerHTML='<div class="muted">Ausgewählt: '+stopName(id)+' <button class="star" id="favToggle">'+(favorites.includes(id)?'★':'☆')+'</button></div>';$('favToggle').onclick=()=>{toggleFav(id);$('favToggle').textContent=favorites.includes(id)?'★':'☆'};$('departures').innerHTML='';renderDepartures()}
function renderMatches(){let q=$('stopSearch').value.trim().toLocaleLowerCase('de');if(!q){$('matches').innerHTML='';return}let a=DB.stops.filter(s=>(s[1].toLocaleLowerCase('de').includes('davos')||s[1].toLocaleLowerCase('de').includes('sertig'))&&s[1].toLocaleLowerCase('de').includes(q));let groups=[...new Map(a.map(s=>[s[1],s])).values()].sort((a,b)=>a[1].localeCompare(b[1],'de')).slice(0,100);$('matches').innerHTML=groups.map(s=>'<button class="stopbtn" data-id="'+s[0]+'">'+s[1]+'</button>').join('');$('matches').querySelectorAll('button').forEach(b=>b.onclick=()=>choose(b.dataset.id))}
$('stopSearch').oninput=renderMatches;
$('searchButton').onclick=renderMatches;
$('stopSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();renderMatches()}});
function renderDepartures(){if(!selected)return;let day=dateInput.value.replaceAll('-','');let threshold=seconds((timeInput.value||'00:00')+':00');let out=[];for(let t of DB.trips){if(!serviceRuns(t[2],day))continue;let ids=stopIds(selected);for(let i=0;i<t[5].length;i++){let st=t[5][i];if(!ids.includes(st[0]))continue;let tm=st[2]||st[1];if(!tm)continue;let depSeconds=seconds(tm), cutoff=threshold; if(depSeconds>=86400&&cutoff<4*3600)cutoff+=86400; if(depSeconds<cutoff)continue; let end=t[5][t[5].length-1];let dest=end[0]===selected?(t[5][0]):end;out.push({tm,route:t[1],dest:stopName(dest[0]),head:t[3]||'',id:t[0]});}}out.sort((a,b)=>seconds(a.tm)-seconds(b.tm));if(!out.length){$('departures').innerHTML='<div class="empty">Für dieses Datum sind keine Abfahrten gefunden.</div>';return}
let seen=new Set();out=out.filter(x=>{let k=x.tm+'|'+x.route+'|'+x.dest;if(seen.has(k))return false;seen.add(k);return true});
$('departures').innerHTML=out.map(x=>'<div class="result"><span class="time">'+fmt(x.tm)+'</span><span class="line">'+routeName(x.route)+'</span><span class="dest"><b>'+x.dest+'</b><small>'+x.head+'</small></span></div>').join('')}
dateInput.onchange=renderDepartures;timeInput.onchange=renderDepartures;$('nowButton').onclick=()=>{timeInput.value=localTime();renderDepartures()};
function toggleFav(id){favorites=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id];localStorage.setItem('davosFavs',JSON.stringify(favorites));renderFav();if(selected===id)renderDepartures()}
function renderFav(){$('favList').innerHTML=favorites.length?favorites.map(id=>'<div class="result"><span class="dest"><b>'+stopName(id)+'</b></span><button class="star" data-id="'+id+'">★</button><button class="stopbtn" data-open="'+id+'">Abfahrten</button></div>').join(''):'<div class="empty">Noch keine Favoriten. Suche eine Haltestelle und füge sie über ★ hinzu.</div>'; $('favList').querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{setTab(false);choose(b.dataset.open)});$('favList').querySelectorAll('.star').forEach(b=>b.onclick=()=>toggleFav(b.dataset.id))}

fetch('fahrplan.json').then(r=>r.json()).then(d=>{DB=d;$('departures').innerHTML='<div class="muted">Fahrplandaten geladen. Bitte Haltestelle suchen.</div>';if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js')}).catch(()=>$('departures').innerHTML='Fahrplandaten konnten nicht geladen werden.');

