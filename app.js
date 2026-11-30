const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
const money=n=>"₹"+Number(n||0).toLocaleString("en-IN");
const val=c=>c?(c.f??c.v??""):"";
const norm=s=>String(s??"").trim().replace(/\s+/g," ").toLowerCase();
let season=new URLSearchParams(location.search).get("season");if(!SEASONS[season])season=DEFAULT_SEASON;
let state={settings:{},players:[],matches:[],groups:[]},timer=null;

async function fetchTab(id,name){
  const r=await fetch(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(name)}&_=${Date.now()}`);
  if(!r.ok)throw new Error("HTTP "+r.status);
  const t=await r.text(),j=JSON.parse(t.slice(t.indexOf("{"),t.lastIndexOf("}")+1));
  let h=j.table.cols.map(c=>(c.label||"").trim()),rows=j.table.rows||[];
  if(h.every(x=>!x)&&rows.length){h=rows[0].c.map(c=>String(val(c)).trim());rows=rows.slice(1)}
  return rows.map(r=>Object.fromEntries(h.map((k,i)=>[k||"c"+i,val(r.c[i])]))).filter(o=>Object.values(o).some(v=>String(v).trim()));
}
function parseGroups(rows){const keys=[];rows.forEach(r=>Object.keys(r).forEach(k=>{if(!keys.includes(k))keys.push(k)}));
  return keys.map(k=>({name:k,names:rows.map(r=>String(r[k]??"").trim()).filter(Boolean)})).filter(g=>g.names.length)}
function outcome(x){const r=String(x.result||"").trim().toLowerCase(),a=norm(x.player1),b=norm(x.player2);
  if(["p1","player1","1","win1",a+" win",a].includes(r))return"p1";
  if(["p2","player2","2","win2",b+" win",b].includes(r))return"p2";
  if(["draw","d","½-½","0.5-0.5"].includes(r))return"draw";return null}
function groupOf(n){const g=state.groups.find(g=>g.names.some(x=>norm(x)==norm(n)));return g?g.name:null}
function stageOf(m){const a=groupOf(m.player1),b=groupOf(m.player2);return a&&a==b?a:null}
function table(names,ms){
  const t={};names.forEach(n=>t[norm(n)]={name:n,played:0,w:0,d:0,l:0,pts:0});
  ms.forEach(x=>{const a=t[norm(x.player1)],b=t[norm(x.player2)],o=outcome(x);if(!a||!b||!o)return;
    if(o=="p1"){a.w++;a.pts++;b.l++}else if(o=="p2"){b.w++;b.pts++;a.l++}else{a.d++;b.d++;a.pts+=.5;b.pts+=.5}a.played++;b.played++});
  const h2h=(A,B)=>{const m=ms.find(x=>(norm(x.player1)==norm(A.name)&&norm(x.player2)==norm(B.name))||(norm(x.player1)==norm(B.name)&&norm(x.player2)==norm(A.name)));
    if(!m)return 0;const o=outcome(m);if(!o||o=="draw")return 0;return norm(o=="p1"?m.player1:m.player2)==norm(A.name)?-1:1};
  return Object.values(t).sort((x,y)=>y.pts-x.pts||y.w-x.w||h2h(x,y)||x.name.localeCompare(y.name));
}
const rowHtml=(r,i,q)=>`<tr class="${q?"q":""}"><td>${i+1}</td><td>${esc(r.name)}${q?'<span class="qtag">Q</span>':""}</td><td>${r.played}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.pts}</td></tr>`;
const head='<thead><tr><th>#</th><th>Player</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>Pts</th></tr></thead>';
function drawSeasons(){
  $("seasons").innerHTML=Object.keys(SEASONS).sort((a,b)=>b-a).map(k=>`<button data-s="${k}" class="${k==season?"on":""}">${esc(SEASONS[k].label)}${SEASONS[k].status=="completed"?" · Archive":""}</button>`).join("");
  $("seasons").querySelectorAll("button").forEach(b=>b.onclick=()=>{season=b.dataset.s;history.replaceState(null,"","?season="+season+location.hash);start()});
}
function render(){
  const S=SEASONS[season],d=S.defaults,s={...d,...state.settings},players=state.players,matches=state.matches;
  const paid=players.filter(p=>String(p.paid).toUpperCase()==="YES").length,fee=Number(s.fee||10),prize=paid*fee;
  document.title="Aero Chess Open · "+S.label;
  $("badge").textContent=S.label.toUpperCase();$("venueLine").textContent=String(s.venue).toUpperCase();
  if(S.poster){$("poster").src=S.poster;$("poster").hidden=false;$("glyph").hidden=true}else{$("poster").hidden=true;$("glyph").hidden=false}
  $("hub").href=$("hub2").href=HUB_URL;
  const other=Object.keys(SEASONS).find(k=>k!=season),sl=$("seasonLink");sl.textContent=SEASONS[other].label+(SEASONS[other].status=="completed"?" (Archive)":"");sl.href="?season="+other;
  sl.onclick=ev=>{ev.preventDefault();season=other;history.replaceState(null,"","?season="+season);scrollTo(0,0);start()};
  const showPrize=S.showPrize!==false;["prizeCard","prize","navPrize"].forEach(id=>$(id).hidden=!showPrize);
  $("playerCount").textContent=players.length||"–";$("registeredCount").textContent=players.length||"–";$("collectedCount").textContent=paid+" paid";
  $("prizePool").textContent=money(prize);$("prizeBig").textContent=money(prize);$("feeText").textContent=money(fee);
  $("eventDate").textContent=s.eventDate;$("prizeNote").textContent=s.prizeNote;$("venue").textContent=s.venue;$("tc").textContent=s.timeControl;
  const w=String(state.settings.winner||"").trim();$("champ").hidden=!w;
  if(w){$("cs").textContent=season;$("champName").textContent=w;$("champRunner").textContent=state.settings.runnerUp?"Runner-up: "+state.settings.runnerUp:""}
  const note=$("note");if(!S.sheetId){note.hidden=false;note.textContent="Season 2 details are coming soon. Players, matches and standings will appear here once registrations open."}else note.hidden=true;
  renderPlayers();renderRounds();renderMatches();renderStandings(S);renderKnockouts();
  $("updatedAt").textContent=S.sheetId?"Updated "+new Date().toLocaleString("en-IN",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"";
}
function renderStandings(S){const W=$("standingsWrap"),lg=$("legend"),G=state.groups,qn=S.qualifyPerGroup||2;
  if(G.length){lg.hidden=false;lg.innerHTML=`Everyone plays everyone in their group. The <b>top ${qn}</b> of each group qualify for the knockouts.`;
    W.innerHTML='<div class="ggrid">'+G.map(g=>{const rows=table(g.names,state.matches);
      return `<div class="gcard"><h3>${esc(g.name)}</h3><div class="tw"><table>${head}<tbody>${rows.map((r,i)=>rowHtml(r,i,i<qn)).join("")}</tbody></table></div></div>`}).join("")+'</div>'}
  else{lg.hidden=true;const rows=table(state.players.map(p=>p.name),state.matches);
    W.innerHTML=`<div class="tw"><table>${head}<tbody>${rows.length?rows.map((r,i)=>rowHtml(r,i,false)).join(""):'<tr><td colspan="7">No standings yet.</td></tr>'}</tbody></table></div>`}}
function renderPlayers(){const q=$("playerSearch").value.trim().toLowerCase(),match=n=>String(n).toLowerCase().includes(q);
  const st=n=>(state.players.find(p=>norm(p.name)==norm(n))||{}).status||"Registered";
  const blocks=state.groups.length?state.groups.map(g=>({t:g.name,l:g.names.filter(match)})):[{t:"",l:state.players.filter(p=>match(p.name)).map(p=>p.name)}];
  let i=0;const html=blocks.filter(b=>b.l.length).map(b=>(b.t?`<div class="gt">${esc(b.t)}</div>`:"")+'<div class="pgrid">'+b.l.map(n=>`<div class="pc"><div><small>PLAYER ${++i}</small><b>${esc(n)}</b></div><i>${esc(st(n))}</i></div>`).join("")+"</div>").join("");
  $("playersGrid").innerHTML=html||'<div class="empty">No players yet.</div>'}
function renderRounds(){const sel=$("roundFilter"),old=sel.value,st=[];
  state.groups.forEach(g=>st.push(g.name));state.matches.forEach(m=>{const k=stageOf(m)||m.round;if(k&&!st.includes(k))st.push(k)});
  sel.innerHTML=`<option value="all">All rounds</option>`+st.map(r=>`<option value="${esc(r)}">${esc(r)}</option>`).join("");sel.value=st.includes(old)?old:"all"}
function card(m){const o=outcome(m),done=!!o,g=stageOf(m);
  const side=(n,w,l)=>`<div class="side ${w?"win":""} ${l?"lose":""}"><b>${esc(n)}</b>${w?'<span class="wt">🏆 WON</span>':""}</div>`;
  const txt=o=="p1"?esc(m.player1)+" won":o=="p2"?esc(m.player2)+" won":o=="draw"?"Draw":(m.result&&!done?esc(m.result):"Pending");
  const label=g?esc(g)+(m.round?" · "+esc(m.round):""):esc(m.round||"Match");
  return `<div class="mc"><div class="rd">${label}</div>${side(m.player1,o=="p1",o=="p2")}<div class="vs">VS</div>${side(m.player2,o=="p2",o=="p1")}<div class="mt">📅 ${esc(m.date||"TBA")}<br>⏰ ${esc(m.time||"TBA")}<br><span class="res ${done?"done":""}">${txt}</span></div></div>`}
function renderMatches(){const f=$("roundFilter").value,ms=f==="all"?state.matches:state.matches.filter(m=>(stageOf(m)||m.round)===f);
  $("matchesList").innerHTML=ms.length?ms.map(card).join(""):`<div class="empty">No matches published yet.</div>`}
function renderKnockouts(){const ko=state.groups.length?state.matches.filter(m=>!stageOf(m)):[];$("knockout").hidden=!ko.length;$("koList").innerHTML=ko.map(card).join("")}
async function load(){const S=SEASONS[season];state={settings:{},players:[],matches:[],groups:[]};
  if(!S.sheetId)return render();
  const T=S.tabs||SHEET_TABS;
  try{const[a,p,m,g]=await Promise.all([fetchTab(S.sheetId,T.settings),fetchTab(S.sheetId,T.players),fetchTab(S.sheetId,T.matches),T.groups?fetchTab(S.sheetId,T.groups).catch(()=>[]):[]]);
    const s={};a.forEach(r=>{const k=Object.keys(r),key=String(r[k[0]]).trim();if(key)s[key]=r[k[1]]});
    if(s.fee)s.fee=Number(s.fee);
    const groups=parseGroups(g);let players=p;
    if(!players.length&&groups.length)players=groups.flatMap(x=>x.names.map(n=>({name:n,status:"Registered"})));
    state={settings:s,players,matches:m,groups};render()}
  catch(e){console.error(e);render();$("updatedAt").textContent="Could not load the sheet. Check it is shared as \"Anyone with the link can view\"."}}
function start(){drawSeasons();clearInterval(timer);load();timer=setInterval(load,window.REFRESH_MS||30000)}
$("playerSearch").addEventListener("input",renderPlayers);$("roundFilter").addEventListener("change",renderMatches);
start();
