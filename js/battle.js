// Duel views. Only numeric identifiers and fixed actions enter event attributes.
const duelViews={play:'Play',rankings:'Ranking',stats:'History',blacklist:'Blacklist',export:'Export'};
const duelModes={hand:'Hand',precision:'Precision',single:'1 on 1',place:'Place',review:'Fine-tune'};
const duelElement=id=>document.getElementById(id);
function renderBattle() {
    try {
        loadBattleData();
        if (!validTurn(battleData.turn,duelDeck())) { battleData.turn=null; duelPlaying=false; }
        switchBattleView(battleView);
    } catch (error) {
        duelElement('battleSubNav').textContent=error.message;
    }
}
function switchBattleView(view) {
    battleView=view;
    duelElement('battleSubNav').innerHTML=Object.entries(duelViews).map(([name,label])=>
        `<button aria-pressed="${view===name}" onclick="switchBattleView('${name}')">${label}</button>`).join('');
    for (const name of Object.keys(duelViews)) duelElement('battle'+name[0].toUpperCase()+name.slice(1)+'View').style.display=view===name?'block':'none';
    ({play:renderBattlePlay,rankings:renderBattleRankings,blacklist:renderBattleBlacklist,stats:renderDuelHistory,export:renderDuelExport})[view]();
}
function duelCard(book) {
    const cover=book.coverUrl?`<img loading="lazy" src="${escapeHTML(book.coverUrl)}" alt="" onerror="this.hidden=true">`:'<span class="duel-blank">◇</span>';
    return `${cover}<span class="duel-name"><b>${escapeHTML(getDisplayTitle(book))}</b><small>${escapeHTML(book.author)}</small></span>`;
}
function renderBattlePlay() {
    const area=duelElement('battlePlayView'), deck=duelDeck(), {order,waiting,pool,byId}=deck;
    const t=battleData.turn;
    if(t?.mode!=='hand' && t?.width>maxHand())t.width=maxHand();
    const placed=order.length-calibrationSeeds(deck).length;
    const progress=`<div class="duel-meta"><span>${placed} / ${pool.length} placed</span><progress max="${pool.length||1}" value="${placed}"></progress></div>`;
    const undo=`<button onclick="undoDuel()" ${undoVotes.length?'':'disabled'}>Undo</button>`;
    if(!duelPlaying || !t) {
        const ready=pool.length>=2 && (waiting.length || calibrationSeeds(deck).length);
        area.innerHTML=`<div class="duel-home">${progress}
            ${duelMessage?`<div class="duel-tools"><strong>${escapeHTML(duelMessage)}</strong>${undo}</div>`:''}
            ${t?`<button class="duel-main" onclick="duelPlaying=true;renderBattlePlay()">Resume · ${duelModes[t.mode]}</button>`:''}
            <div class="duel-grid">
              <button onclick="beginDuel('hand')" ${pool.length>=2?'':'disabled'}><b>Hand</b><small id="handLabel">Keep your top ${duelWidth()}</small></button>
              <button onclick="beginDuel('precision')" ${ready?'':'disabled'}><b>Precision</b><small>Place between books</small></button>
              <button onclick="beginDuel('single')" ${pool.length>=2?'':'disabled'}><b>1 on 1</b><small>${ready?'Narrow the range':'Check close pairs'}</small></button>
              <button onclick="switchBattleView('rankings')" ${pool.length>=2?'':'disabled'}><b>Place</b><small>Recheck one book</small></button>
              <button onclick="startRange()" ${order.length>=2?'':'disabled'}><b>Fine-tune</b><small>Compare close neighbours</small></button>
            </div>
            <div class="duel-tools">
              <label>Hand size <select id="handSize" onchange="setDuelWidth(this.value)">${widthOptions()}</select></label>
              <label>Deal <select id="battleSessionOrder" onchange="saveBattleOrder(this.value)"><option value="random">Random</option><option value="bottom-up">Bottom → Top</option></select></label>
            </div>
            ${order.length>=2?`<div class="duel-tools">Fine-tune <label>From # <input id="duelFrom" type="number" min="1" max="${order.length-1}" value="1"></label>
              <label>To # <input id="duelTo" type="number" min="2" max="${order.length}" value="${order.length}"></label></div>`:''}
            ${pool.length<2?'<p>Two finished books required.</p>':!ready?'<p>All books ranked.</p>':''}</div>`;
        duelElement('handSize').value=duelWidth();duelElement('battleSessionOrder').value=battleOrder;
        return;
    }
    if(t.mode==='hand'){renderFixedHand(area,t,deck,undo);return;}
    const header=`<div class="duel-tools"><b>${duelModes[t.mode]}</b>${undo}<button onclick="duelPlaying=false;renderBattlePlay()">Pause</button></div>`;
    const review=t.mode==='review', picks=review?[]:DuelRating.probes(t);
    const bracket=(t.mode==='single'||t.mode==='precision')&&(t.lo>0||t.hi<t.base.length)?duelRange(
        DuelRating.estimate(battleData,t.base,[t.target]).elo,t.base[t.hi],t.base[t.lo-1]):'';
    const caption=review?`#${t.index+1} or #${t.index+2}`:`#${t.lo+1} – #${t.hi+1}${bracket?" · "+bracket+" Elo":""}`;
    const toolbar=`${header}<div class="duel-meta"><span>${caption}</span><small>${review? t.skip.length+' checked':order.length+' / '+pool.length+' ranked'}</small></div>`;
    if (review || picks.length===1) {
        const ids=review?[t.a,t.b]:[t.target,t.base[picks[0]]];
        area.innerHTML=`<div class="duel-home">${toolbar}<div class="duel-versus">${ids.map((id,i)=>
            `<button onclick="voteDuel(${i})">${duelCard(byId.get(id))}<small>${i?'2 →':'← 1'}</small></button>`).join('')}</div></div>`;
    } else {
        const key=i=>'<kbd>'+(i<9?i+1:i===9?'0':'–')+'</kbd>';
        area.innerHTML=`<div class="duel-home">${toolbar}
            <div class="duel-target">${duelCard(byId.get(t.target))}</div>
            <div class="duel-hand">${picks.map((index,i)=>
                `<button class="duel-anchor" onclick="voteDuel(${i})"><small>#${index+1}</small>${duelCard(byId.get(t.base[index]))}<span>↑ Above</span>${key(i)}</button>`).join('')}
                <button class="duel-anchor duel-skip" onclick="voteDuel(${picks.length})"><span>Skip</span>${key(picks.length)}</button></div></div>`;
    }
    const play=area.querySelector('.duel-home');
    if(play && play.getBoundingClientRect().top<0) play.scrollIntoView({block:'start'});
}
function startRange() {
    const from=Number(duelElement('duelFrom').value),to=Number(duelElement('duelTo').value);
    if (!Number.isInteger(from)||!Number.isInteger(to)||from<1||to>duelDeck().order.length||from>=to) return alert('Invalid range.');
    beginDuel('review',null,from-1,to);
}
function duelSearch(target,rows,limit=Infinity) {
    const area=duelElement(target);
    area.innerHTML='<div class="duel-tools"><input type="search" placeholder="Title, author or series" aria-label="Search Duel"><button>Show all</button></div><div class="duel-rows"></div>';
    const field=area.querySelector('input'),all=area.querySelector('button');
    function show(){
        const q=field.value.trim().toLowerCase();
        const match=rows.filter(({book:b})=>!q || [b.title,getDisplayTitle(b),b.author,b.series].join(' ').toLowerCase().includes(q));
        all.hidden=!!q || match.length<=limit;
        area.querySelector('.duel-rows').innerHTML=match.slice(0,q?Infinity:limit).map(r=>r.html).join('') || '<p>No books</p>';
    }
    field.oninput=show; all.onclick=()=>{limit=Infinity;show();};show();
}
function duelRange(elo,lower,upper,conflict=false) {
    if(conflict)return 'Recheck';
    if(upper&&lower)return elo.get(lower)===elo.get(upper)?'≈ '+elo.get(lower):elo.get(lower)+'–'+elo.get(upper);
    return upper?'≤ '+elo.get(upper):lower?'≥ '+elo.get(lower):'';
}
function duelTable() {
    const deck=duelDeck(),seeds=new Set(calibrationSeeds(deck));
    const {rows,elo,limits}=DuelRating.estimate(battleData,deck.order,deck.waiting.map(b=>b.importOrder));
    const ranges=DuelRating.opponentRanges(battleData,deck.order);
    return rows.map((id,i)=>{
        const gap=limits.get(id);
        const {lower,upper,conflict}=gap?{lower:deck.order[gap.hi],upper:deck.order[gap.lo-1],conflict:gap.conflict}:ranges.get(id)||{};
        const range=duelRange(elo,lower,upper,conflict);
        return {id,book:deck.byId.get(id),rank:i+1,provisional:!!gap||seeds.has(id),elo:elo.get(id),range};
    });
}
function renderBattleRankings() {
    const {byId,waiting}=duelDeck(),table=duelTable(),shown=new Set(table.map(r=>r.id));
    const rows=[...table,...waiting.filter(b=>!shown.has(b.importOrder)).map(book=>({book,id:book.importOrder}))].map(({id,book,provisional,rank,elo,range})=>{
        const label=rank?(provisional?'≈':'#')+rank:'—';
        const score=rank?`<span class="duel-elo">${elo} Elo<small>${range}</small></span>`:'';
        return {book,html:`<div class="duel-row"><strong>${label}</strong>${duelCard(book)}
          ${score}<button onclick="beginDuel('place',${id})" ${byId.size<2?'disabled':''}>${rank?'Check':'Place'}</button></div>`};
    });
    duelSearch('battleRankingsView',rows,battleRankingLimit);
}
function renderBattleBlacklist() {
    const all=books.filter(b=>b.exclusiveShelf==='read'),blocked=new Set(battleData.blacklist);
    const rows=all.map(book=>{
        const id=book.importOrder;
        return {book,html:`<div class="duel-row">${duelCard(book)}
           <button onclick="toggleBlacklist(${id})">${blocked.has(id)?'Allow':'Block'}</button></div>`};
    });
    for(const name of new Set(all.map(b=>b.series).filter(Boolean))) {
        const group=all.filter(b=>b.series===name).sort((a,b)=>(a.seriesNumber??Infinity)-(b.seriesNumber??Infinity));
        if(group.length<2)continue;
        const ids=group.map(b=>b.importOrder);
        rows.unshift({book:group[0],html:`<div class="duel-row"><b>${escapeHTML(name)}</b>
            <button onclick="toggleBlacklist(${ids.join(',')})">${ids.every(id=>blocked.has(id))?'Allow':'Block'} series</button>
            <button onclick="keepFirst([${ids.join(',')}])">First only</button></div>`});
    }
    duelSearch('battleBlacklistView',rows);
}
function keepFirst(ids) {
    changeDuel(()=>{
        battleData.blacklist=[...new Set([...battleData.blacklist,...ids.slice(1)])].filter(id=>id!==ids[0]);
        battleData.turn=null;
    });
    undoVotes=[];duelPlaying=false;renderBattleBlacklist();
}
function renderDuelHistory() {
    const {order,byId}=duelDeck();
    const recent=Object.values(battleData.pairs).filter(p=>byId.has(p.a)&&byId.has(p.b)).sort((a,b)=>b.at-a.at).slice(0,40);
    duelElement('battleStatsView').innerHTML=`<div class="duel-home"><h3>${order.length} ranked · ${battleData.moves} choices</h3>
        <p>${recent.length?'Recent comparisons':'No comparisons'}</p>${recent.map(p=>`<div class="duel-row">${escapeHTML(getDisplayTitle(byId.get(p.score?p.a:p.b)))} › ${escapeHTML(getDisplayTitle(byId.get(p.score?p.b:p.a)))}</div>`).join('')}
        ${battleData.archive?'<button onclick="downloadOldDuel()">Export previous Duel</button>':''}</div>`;
}
function renderDuelExport() {
    const order=duelTable();
    const area=duelElement('battleExportView');
    area.innerHTML=`<div class="duel-home"><div class="duel-tools">
        <label><input type="checkbox" checked> Rank</label><label><input type="checkbox" checked> Author</label>
        <label><input type="checkbox"> Percentile</label><label><input type="checkbox"> Elo</label><label>Top <input type="number" value="${order.length}" min="1"></label></div>
        <textarea rows="12" readonly aria-label="Ranking"></textarea><div class="duel-tools"><button>Copy</button><button>Download</button></div></div>`;
    const [rank,author,score,rating,limit]=area.querySelectorAll('input'),text=area.querySelector('textarea'),[copy,download]=area.querySelectorAll('button');
    area.oninput=()=>{
        text.value=order.slice(0,Math.max(1,Number(limit.value)||order.length)).map((id,i)=>{
            const {book:b,provisional,elo}=id;
            return (rank.checked?(provisional?'≈':'')+(i+1)+'. ':'')+getDisplayTitle(b)+(author.checked&&b.author?' — '+b.author:'')+
                (rating.checked?' · '+elo+' Elo':'')+
                (score.checked&&order.length>1?' · '+DuelRating.positionScore(i,order.length).toFixed(1)+'%':'');
        }).join('\n');
    };
    area.oninput();
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(text.value);copy.textContent='Copied';}catch{text.select();}};
    download.onclick=()=>saveDownload(new Blob([text.value],{type:'text/plain'}),'ranking.txt');
}
document.addEventListener('keydown',e=>{
    if (!duelPlaying || battleView!=='play' || !duelElement('tab-battle').classList.contains('active') || editingBook ||
        e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input,textarea,select,[contenteditable]'))return;
    if(e.key==='Escape'){duelPlaying=false;renderBattlePlay();return;}
    if(e.key==='Backspace'){e.preventDefault();undoDuel();return;}
    const t=battleData.turn, count=t.mode==='hand'?t.slots.length:t.mode==='review'?1:DuelRating.probes(t).length;
    const gap=t.mode==='hand' && e.key===' '?count:count===1&&e.key==='ArrowLeft'?0:count===1&&e.key==='ArrowRight'?1:'1234567890-'.indexOf(e.key);
    if(gap>=0&&gap<=count){e.preventDefault();voteDuel(gap);}
});
