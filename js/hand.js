function swapAnchors(from,to) {
    const t=battleData.turn;
    if(!duelPlaying || t?.mode!=='hand' || !validTurn(t,duelDeck()))return;
    const picks=DuelRating.probes(t);
    const a=t.base[picks[from]],b=t.base[picks[to]];
    if(!a||!b||a===b)return;
    if(changeDuel(()=>{
        const order=battleData.order,i=order.indexOf(a),j=order.indexOf(b);
        [order[i],order[j]]=[order[j],order[i]];
        [t.base[picks[from]],t.base[picks[to]]]=[b,a];
        battleData.moves++;
        DuelRating.record(battleData,...(from<to?[b,a]:[a,b]));
    },true))renderBattlePlay();
}
function renderTouchHand(area,t,deck,picks,undo) {
    const target=deck.byId.get(t.target);
    const tiles=picks.map((index,i)=>{
        const book=deck.byId.get(t.base[index]);
        return `<button data-drop="${i}" data-drag="${i}" class="hand-tile" aria-label="Before ${escapeHTML(getDisplayTitle(book))}">
            <span class="hand-number">${i+1}</span>${duelCard(book)}</button>`;
    });
    area.innerHTML=`<div class="hand-screen">
        <div class="hand-line"><button onclick="duelPlaying=false;renderBattlePlay()">‹ Pause</button>
        <small>${deck.order.length} / ${deck.pool.length}</small>${undo}</div>
        <div class="hand-lead" data-drag="-1">${duelCard(target)}</div>
        <small class="hand-range">Place before · #${t.lo+1}–${t.hi+1}</small>
        <div class="hand-pad">${tiles.join('')}</div>
        <button data-drop="${picks.length}" class="hand-last duel-skip">Skip</button>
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
window.addEventListener('resize',()=>{
    if(duelPlaying && battleView==='play' && battleData?.turn?.mode==='hand'
        && duelElement('tab-battle').classList.contains('active') &&
        Boolean(document.querySelector('.hand-screen'))!==touchHand())renderBattlePlay();
});
