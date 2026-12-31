yrEl('openYearReview').onclick=openYearReview;
yrEl('closeYearReview').onclick=closeYearReview;
yrEl('yearReviewModal').onclick=e=>{if(e.target===e.currentTarget)closeYearReview();};
yrEl('reviewYearSelect').onchange=e=>generateYearReview(Number(e.target.value));
yrEl('exportReviewPNG').onclick=exportReviewAsPNG;
function reviewMenu(open){
    yrEl('reviewFooter').hidden=!open;
    yrEl('reviewMore').setAttribute('aria-expanded',String(open));
}
yrEl('reviewMore').onclick=()=>reviewMenu(yrEl('reviewFooter').hidden);
yrEl('importReviewCovers').onclick=()=>yrEl('reviewCoverFile').click();
yrEl('reviewCoverFile').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    const state=yearReview,notice=yrEl('reviewNotice');
    try{
        const count=await ReviewCovers.install(file);
        if(state!==yearReview)return;
        notice.textContent=count+' covers ready.';
        await showReviewCard(state.index);
    }catch{notice.textContent='Could not load cover pack.';}
};
document.addEventListener('keydown',e=>{
    if(!yearReview||yrEl('yearReviewModal').style.display==='none')return;
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(!yrEl('reviewFooter').hidden)reviewMenu(false);else closeYearReview();return;}
    if(e.key==='Tab'){
        const visible=[...yrEl('yearReviewPanel').querySelectorAll('button,select')].filter(el=>!el.disabled&&el.offsetWidth);
        const first=visible[0],last=visible.at(-1);
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
        if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }
    if(yrEl('reviewFooter').hidden&&!e.target.closest('select')&&['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();showReviewCard(yearReview.index+(e.key==='ArrowRight'?1:-1));
    }
    e.stopImmediatePropagation();
},true);
{
    const area=yrEl('yearReviewContent');
    let start=null;
    area.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0)return;
        start=e;
        area.setPointerCapture(e.pointerId);
    };
    area.onpointercancel=area.onlostpointercapture=()=>{start=null;};
    area.onpointerup=e=>{
        if(!yearReview||start?.pointerId!==e.pointerId)return;
        const dx=e.clientX-start.clientX,dy=e.clientY-start.clientY;
        start=null;
        if(!yrEl('reviewFooter').hidden){reviewMenu(false);return;}
        if(Math.abs(dx)<9&&Math.abs(dy)<9){
            const r=area.getBoundingClientRect();
            const next=yearReview.index+(e.clientX-r.left<r.width*.4?-1:1);
            showReviewCard(next===yearReview.model.cards.length?0:next);
        }else if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.3)showReviewCard(yearReview.index+(dx<0?1:-1));
    };
}
