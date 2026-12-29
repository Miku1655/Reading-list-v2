// A hand stays in play for one pass. Each challenger appears exactly once.
// Keep confirmed ranks when resuming an existing library. Fill empty slots
// from the deal, leaving at least one challenger for a small library.
function dealHand(deck) {
    const size=Math.min(duelWidth(),deck.pool.length-1);
    const slots=deck.order.slice(0,size);
    const queue=scheduleBooks(deck.waiting);
    const starters=queue.splice(0,size-slots.length);
    if(battleOrder==='bottom-up')starters.reverse();
    slots.push(...starters);
    // Dealing a card is not a win. Recheck unconfirmed starters in calibration.
    battleData.seeds=[...new Set([...(battleData.seeds||[]),...starters.slice(deck.order.length?0:1)])];
    battleData.order.push(...starters);
    // A replay of a complete table offers the remaining books again.
    if(!queue.length){
        const rest=deck.order.slice(size);
        if(battleOrder==='bottom-up')queue.push(...rest.reverse());
        else queue.push(...scheduleBooks(rest.map(id=>deck.byId.get(id))));
    }
    battleData.turn=queue.length?{mode:'hand',slots,total:queue.length,target:queue.shift(),queue}:null;
}
function playHand(t,choice) {
    const {slots,target,queue}=t;
    if(!Number.isInteger(choice)||choice<0||choice>slots.length)throw Error('Invalid slot.');
    for (const [i,id] of slots.entries()) {
        DuelRating.record(battleData,i<choice?id:target,i<choice?target:id,slots.length);
    }
    const next=slots.slice();
    if(choice<slots.length) {
        insertInOrder(target,choice,slots);
        next.splice(choice,0,target);
        next.pop();
    }
    // Skip only places a book below the hand. Leave its exact rank open for Precision.
    battleData.turn=queue.length?{...t,slots:next,target:queue[0],queue:queue.slice(1)}:null;
    if(!battleData.turn)duelMessage='Hand complete';
}
function swapAnchors(from,to) {
    const t=battleData.turn;
    if(!duelPlaying || t?.mode!=='hand' || !validTurn(t,duelDeck()))return;
    const a=t.slots[from],b=t.slots[to];
    if(!a||!b||a===b)return;
    if(changeDuel(()=>{
        const order=battleData.order,i=order.indexOf(a),j=order.indexOf(b);
        [order[i],order[j]]=[order[j],order[i]];
        [t.slots[from],t.slots[to]]=[b,a];
        battleData.moves++;
        const lo=Math.min(from,to),hi=Math.max(from,to);
        for(let k=lo+1;k<=hi;k++)DuelRating.record(battleData,t.slots[lo],t.slots[k],hi-lo);
        for(let k=lo+1;k<hi;k++)DuelRating.record(battleData,t.slots[k],t.slots[hi],hi-lo);
    },true))renderBattlePlay();
}
function renderFixedHand(area,t,deck,undo) {
    const target=deck.byId.get(t.target);
    const tiles=t.slots.map((id,i)=>{
        const book=deck.byId.get(id);
        return `<button data-drop="${i}" data-drag="${i}" class="hand-tile" aria-label="Place at #${i+1} · ${escapeHTML(getDisplayTitle(book))}">
            <span class="hand-number">${i+1}</span>${duelCard(book)}</button>`;
    });
    const columns=tiles.length===10?5:tiles.length<=4?2:3;
    const rows=Math.ceil(tiles.length/columns);
    area.innerHTML=`<div class="hand-screen">
        <div class="hand-line"><button onclick="duelPlaying=false;renderBattlePlay()">‹ Pause</button>
        <small>${t.total-t.queue.length} / ${t.total}</small>${undo}</div>
        <div class="hand-lead" data-drag="-1">${duelCard(target)}</div>
        <small class="hand-range">Top ${tiles.length}</small>
        <div class="hand-pad" style="--cols:${columns};--rows:${rows}">${tiles.join('')}</div>
        <button data-drop="${tiles.length}" class="hand-last duel-skip">Skip</button>
    </div>`;
    const screen=area.firstElementChild;
    let drag=null;
    const clear=()=>{
        if(!drag)return;
        drag.ghost?.remove();
        drag.over?.classList.remove('hand-over');
        drag.source.classList.remove('hand-picked');
        drag=null;
    };
    screen.addEventListener('pointerdown',e=>{
        const source=e.target.closest('[data-drag]');
        if(!source || drag || e.button!==0 || !e.isPrimary)return;
        drag={source,x:e.clientX,y:e.clientY,id:e.pointerId};
        source.setPointerCapture(e.pointerId);
    });
    screen.addEventListener('pointermove',e=>{
        if(!drag||drag.id!==e.pointerId)return;
        if(!drag.ghost){
            if(Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<8)return;
            drag.ghost=document.createElement('div');
            drag.ghost.className='hand-ghost';
            drag.ghost.textContent=drag.source.querySelector('b').textContent;
            screen.appendChild(drag.ghost);
            drag.source.classList.add('hand-picked');
        }
        drag.ghost.style.left=Math.max(68,Math.min(innerWidth-68,e.clientX))+'px';
        drag.ghost.style.top=Math.max(42,e.clientY-45)+'px';
        const destination=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drop]');
        drag.over?.classList.remove('hand-over');
        drag.over=destination && destination!==drag.source &&
            (drag.source.dataset.drag==='-1'||destination.hasAttribute('data-drag')) ? destination:null;
        drag.over?.classList.add('hand-over');
    });
    screen.addEventListener('pointerup',e=>{
        if(!drag || drag.id!==e.pointerId)return;
        const {source,ghost,over}=drag;
        clear();
        if(!ghost)return;
        // A cancelled drag must not fall through as a tap on the original tile.
        const suppress=event=>{event.preventDefault();event.stopImmediatePropagation();};
        screen.addEventListener('click',suppress,{once:true,capture:true});
        setTimeout(()=>screen.removeEventListener('click',suppress,true),350);
        if (!over || t!==battleData.turn)return;
        const from=Number(source.dataset.drag),to=Number(over.dataset.drop);
        if(from===-1)voteDuel(to);else swapAnchors(from,to);
    });
    screen.addEventListener('pointercancel',clear);
    screen.addEventListener('lostpointercapture',clear);
    screen.addEventListener('contextmenu',e=>e.preventDefault());
    screen.addEventListener('dragstart',e=>e.preventDefault());
    screen.addEventListener('click',e=>{
        const tile=e.target.closest('[data-drop]');
        if(tile && t===battleData.turn)voteDuel(Number(tile.dataset.drop));
    });
}
