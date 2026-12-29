// Storage boundary for Duel. Old results travel as a downloadable archive only.
const BATTLE_KEY='reading_battle_data', BATTLE_LIMIT_KEY='reading_battle_ranking_limit';
const BATTLE_ORDER_KEY='reading_battle_order', BATTLE_COMPLEX_KEY='reading_battle_complex';
const DUEL_WIDTH_KEY='reading_duel_width';
let battleData, battleSource, battleRankingLimit, battleOrder, battleView='play';
let undoVotes=[], duelPlaying=false, duelMessage='';
const normalizeBattleOrder=value=>value==='bottom-up'?value:'random';
const touchHand=()=>!!window.ReadingListNative || matchMedia('(max-width:768px)').matches;
const maxHand=()=>touchHand()?9:10;
const duelWidth=()=>Math.min(maxHand(),Math.max(2,Math.trunc(Number(localStorage.getItem(DUEL_WIDTH_KEY))||9)));
const widthOptions=()=>Array.from({length:maxHand()-1},(_,i)=>'<option>'+ (i+2) +'</option>').join('');
function setDuelWidth(value) {
    localStorage.setItem(DUEL_WIDTH_KEY,value);
    document.getElementById('duelWidth').value=duelWidth();
    const label=document.getElementById('handLabel');
    if(label)label.textContent='Keep your top '+duelWidth();
}
function saveBattleOrder(value) {
    battleOrder=normalizeBattleOrder(value);
    localStorage.setItem(BATTLE_ORDER_KEY,battleOrder);
    document.getElementById('optionsBattleOrder').value=battleOrder;
}
function saveBattleRankingLimit(value) {
    battleRankingLimit=Math.min(500,Math.max(1,Math.trunc(Number(value)||20)));
    localStorage.setItem(BATTLE_LIMIT_KEY,battleRankingLimit);
    refreshOptions();
}
function clearDuelView() {
    duelPlaying=false; undoVotes=[]; duelMessage=''; battleView='play';
}
function readDuel() {
    const raw=JSON.parse(localStorage.getItem(BATTLE_KEY)??'{}');
    if (!isRecord(raw)) throw Error('Unreadable Duel data.');
    return DuelRating.decode(raw);
}
function loadBattleData() {
    const source=localStorage.getItem(BATTLE_KEY);
    if (source!==battleSource) {undoVotes=[];duelPlaying=false;}
    battleData=readDuel();
    if(battleData.turn?.mode!=='hand' && battleData.turn?.width>maxHand())battleData.turn.width=maxHand();
    battleSource=source;
    battleRankingLimit=Math.min(500,Math.max(1,Math.trunc(Number(localStorage.getItem(BATTLE_LIMIT_KEY))||20)));
    battleOrder=normalizeBattleOrder(localStorage.getItem(BATTLE_ORDER_KEY));
}
function saveBattleData() {
    requireCurrentLibrary();
    if (localStorage.getItem(BATTLE_KEY)!==battleSource) throw Error('Duel changed. Reload first.');
    const next=JSON.stringify(battleData);
    localStorage.setItem(BATTLE_KEY,next);
    battleSource=next;
}
function changeDuel(fn,remember=false) {
    const previous=JSON.stringify(battleData);
    try {
        fn(); saveBattleData();
        if (remember) { undoVotes.push(previous); if(undoVotes.length>12)undoVotes.shift(); }
    } catch (error) {
        battleData=JSON.parse(previous);
        duelPlaying=false;
        alert(error.name==='QuotaExceededError'?'Storage full. Export a backup.':error.message);
        return false;
    }
    return true;
}
function getBattlePool() {
    const blocked=new Set(battleData.blacklist);
    return books.filter(b=>b.exclusiveShelf==='read' && !blocked.has(b.importOrder));
}
function duelDeck() {
    const pool=getBattlePool(), byId=new Map(pool.map(b=>[b.importOrder,b]));
    const order=battleData.order.filter(id=>byId.has(id)), placed=new Set(order);
    return {pool,byId,order,waiting:pool.filter(b=>!placed.has(b.importOrder))};
}
function scheduleBooks(list) {
    const copy=list.slice();
    for(let i=copy.length-1;i>0;i--) {
        const j=Math.floor(Math.random()*(i+1));
        [copy[i],copy[j]]=[copy[j],copy[i]];
    }
    if(battleOrder==='bottom-up')copy.sort((a,b)=>a.rating-b.rating);
    else if(uiPreferences.duelStarGuide)copy.sort((a,b)=>b.rating-a.rating);
    return copy.map(b=>b.importOrder);
}
function insertInOrder(id,index,base) {
    const order=battleData.order.filter(x=>x!==id);
    const at=index<base.length ? order.indexOf(base[index]) : order.length;
    order.splice(at,0,id);
    battleData.order=order;
}
function validTurn(t,deck) {
    if (!t || !['hand','precision','single','place','review'].includes(t.mode)) return false;
    if(t.mode==='hand') {
        const ids=[...(Array.isArray(t.slots)?t.slots:[]),t.target,...(Array.isArray(t.queue)?t.queue:[])];
        return Array.isArray(t.slots) && Array.isArray(t.queue) && Number.isSafeInteger(t.total) && t.total>t.queue.length && t.slots.length>0 && t.slots.length<=10 &&
            ids.every(id=>deck.byId.has(id)) && new Set(ids).size===ids.length &&
            t.slots.every((id,i)=>deck.order[i]===id);
    }
    if (t.mode==='review') return deck.order[t.index]===t.a && deck.order[t.index+1]===t.b && deck.byId.has(t.a) && deck.byId.has(t.b)
        && Number.isInteger(t.start) && t.start>=0 && t.end<=deck.order.length && t.start<=t.index && t.index+1<t.end && Array.isArray(t.skip);
    const base=deck.order.filter(id=>id!==t.target);
    return deck.byId.has(t.target) && t.base?.length===base.length && Array.isArray(t.base) &&
        base.every((id,i)=>t.base[i]===id) && Number.isInteger(t.lo) && Number.isInteger(t.hi)
        && t.lo>=0 && t.lo<t.hi && t.hi<=base.length && Number.isInteger(t.width) && t.width>=2 && t.width<=10
        && (t.focus==null || (Number.isInteger(t.focus)&&t.focus>=0&&t.focus<=base.length && Number.isSafeInteger(t.stride)))
        && (t.queue==null || Array.isArray(t.queue));
}
function newTurn(mode,target,queue=[]) {
    const {order}=duelDeck(),base=order.filter(x=>x!==target);
    const t={mode,target,base,lo:0,hi:base.length,width:duelWidth(),queue,answers:[]};
    if(mode==='place' && !order.includes(target)){
        const {lo,hi}=DuelRating.bounds(battleData,target,base);
        if(lo<hi)Object.assign(t,{lo,hi});
    }
    if (mode==='place' && order.includes(target)) Object.assign(t,{focus:order.indexOf(target),stride:0});
    return t;
}
function nextPlacement(mode,queue) {
    const deck=duelDeck(),waiting=new Set(deck.waiting.map(b=>b.importOrder));
    queue=queue.filter(id=>waiting.has(id));
    const base=deck.order.slice();
    if(!base.length && queue.length>=2) {
        const seed=queue.shift();
        battleData.order.push(seed);base.push(seed);
    }
    battleData.turn=null;
    while(queue.length && base.length) {
        const target=queue.shift();
        const {lo,hi}=DuelRating.bounds(battleData,target,base);
        if(lo!==hi) {
            battleData.turn={mode,target,base,lo,hi,width:duelWidth(),queue,answers:[]};
            break;
        }
        // Exactly one possible gap. No new vote or manufactured pair.
        insertInOrder(target,lo,base);
        base.splice(lo,0,target);
    }
}
function calibrationSeeds(deck) {
    return (battleData.seeds||[]).filter(id=>deck.byId.has(id));
}
function startCalibration(mode,deck) {
    const seeds=calibrationSeeds(deck),pending=new Set(seeds);
    const queue=[...seeds,...scheduleBooks(deck.waiting)];
    if(!queue.length) {
        if(mode==='single')nextReview(0,deck.order.length);
        return;
    }
    // Random starters were never compared to each other. Keep all their
    // pair results, but do not use their initial deal order as evidence.
    battleData.order=battleData.order.filter(id=>!pending.has(id));
    battleData.seeds=(battleData.seeds||[]).filter(id=>!pending.has(id));
    nextPlacement(mode,queue);
    if(!battleData.turn)duelMessage='All placed';
}
function nextReview(start,end,skip=[]) {
    const {order}=duelDeck();
    const pair=DuelRating.weakest(order,battleData,start,end,skip);
    battleData.turn=pair ? {mode:'review',start,end,skip,index:pair.i,a:pair.a,b:pair.b} : null;
}
function beginDuel(mode,id,start,end) {
    const deck=duelDeck();
    if (deck.pool.length<2) return;
    if (battleData.turn && !confirm('Replace the paused round? Placed books stay ranked.')) return;
    undoVotes=[]; duelMessage='';
    if(!changeDuel(()=>{
        if(mode==='hand') dealHand(deck);
        else if(mode==='review') nextReview(start,end);
        else if(mode==='place') {
            if (!deck.byId.has(id)) throw Error('Unavailable book.');
            if (!deck.order.length) battleData.order.push(deck.waiting.find(b=>b.importOrder!==id).importOrder);
            battleData.turn=newTurn('place',id);
        } else startCalibration(mode,deck);
    }))return;
    duelPlaying=!!battleData.turn;
    switchBattleView('play');
}
function voteDuel(choice) {
    const t=battleData.turn;
    if (!duelPlaying || !validTurn(t,duelDeck())) return;
    if(!changeDuel(()=>{
        battleData.moves++;
        duelMessage="";
        if(t.mode==='hand') playHand(t,choice);
        else if(t.mode==='review') {
            const {a,b}=t,order=battleData.order;
            if(choice===1) {
                const i=order.indexOf(a),j=order.indexOf(b);
                [order[i],order[j]]=[b,a];
            }
            DuelRating.record(battleData,choice?b:a,choice?a:b);
            nextReview(t.start,t.end,[...t.skip,DuelRating.pairKey(a,b)]);
        } else {
            const next=DuelRating.choose(t,choice);
            const pending=Array.isArray(t.answers)?t.answers:[];
            const probes=DuelRating.probes(t);
            // Persist each answer immediately, even when the user changes modes
            // before reaching a single gap. Flush pending pre-1.3.1 answers once.
            for(const pair of pending) {
                if(Array.isArray(pair)&&pair.length===2&&pair.includes(t.target)&&pair[0]!==pair[1]&&
                    pair.every(id=>Number.isSafeInteger(id)&&id>0))DuelRating.record(battleData,...pair);
            }
            next.answers=[];
            probes.forEach((index,i)=>{
                const id=t.base[index];
                DuelRating.record(battleData,i<choice?id:t.target,i<choice?t.target:id,probes.length);
            });
            if (next.lo===next.hi) {
                insertInOrder(t.target,next.lo,t.base);
                battleData.seeds=(battleData.seeds||[]).filter(id=>id!==t.target);
                duelMessage='#'+(next.lo+1)+' · '+getDisplayTitle(duelDeck().byId.get(t.target));
                if(t.mode==='place') battleData.turn=null;
                else nextPlacement(t.mode,t.queue||[]);
            } else battleData.turn=next;
        }
        if(!battleData.turn) {
            duelMessage ||= 'Review complete';
            battleData.sessions.push({mode:t.mode,date:Date.now(),placed:duelDeck().order.length,moves:battleData.moves});
            duelPlaying=false;
        }
    },true)) return;
    renderBattlePlay();
}
function undoDuel() {
    if (!undoVotes.length) return;
    if(changeDuel(()=>{battleData=JSON.parse(undoVotes.at(-1));})) {
        undoVotes.pop();duelPlaying=true;duelMessage='';renderBattlePlay();
    }
}
function toggleBlacklist(...ids) {
    if(changeDuel(()=>{
        const blocked=new Set(battleData.blacklist);
        const clear=ids.every(id=>blocked.has(id));
        for(const id of ids) if(clear) blocked.delete(id); else blocked.add(id);
        battleData.blacklist=[...blocked];
        if(!validTurn(battleData.turn,duelDeck())) battleData.turn=null;
    })) { undoVotes=[];duelPlaying=false;switchBattleView(battleView); }
}
async function resetBattleStats() {
    if(!confirm('Reset Duel? Blacklist stays.'))return;
    try {
        loadBattleData();
        await LibraryBackups.before('Before Duel reset');
        changeDuel(()=>{battleData=DuelRating.decode({blacklist:battleData.blacklist, ratingVersion:3, archive:battleData.archive});});
        clearDuelView();
    } catch(error) {alert(error.message);}
}
function resetBlacklist() {
    if (!confirm('Clear blacklist?'))return;
    loadBattleData();toggleBlacklist(...battleData.blacklist);
}
function downloadOldDuel() {
    const data=readDuel();
    if (!data.archive) return alert('No previous Duel.');
    saveDownload(new Blob([data.archive],{type:'application/json'}),'duel-previous.json');
}
document.getElementById('duelWidth').innerHTML=widthOptions();
