yrEl('openYearReview').onclick=openYearReview;
yrEl('closeYearReview').onclick=closeYearReview;
yrEl('yearReviewModal').onclick=e=>{if(e.target===e.currentTarget)closeYearReview();};
yrEl('reviewYearSelect').onchange=e=>generateYearReview(Number(e.target.value));
yrEl('exportReviewPNG').onclick=exportReviewAsPNG;
function reviewMenu(open){
    yrEl('reviewFooter').hidden=!open;
    if(open)warmReviewExport();
    yrEl('reviewMore').setAttribute('aria-expanded',String(open));
}
yrEl('reviewExportType').onchange=warmReviewExport;
yrEl('reviewMore').onclick=()=>reviewMenu(yrEl('reviewFooter').hidden);
yrEl('importReviewCovers').onclick=()=>yrEl('reviewCoverFile').click();
yrEl('reviewCoverFile').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    const state=yearReview,notice=yrEl('reviewNotice');
    try{
        const count=await ReviewCovers.install(file);
        if(state!==yearReview)return;
        state.images.clear();state.png=null;
        notice.textContent=count+' covers ready.';
        await showReviewCard(state.index);
    }catch{notice.textContent='Could not load cover pack.';}
};
document.addEventListener('keydown',e=>{
    if(!yearReview||yrEl('yearReviewModal').style.display==='none')return;
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(!yrEl('reviewFooter').hidden)reviewMenu(false);else closeYearReview();return;}
    if(e.key==='Tab'){
        const visible=[...yrEl('yearReviewPanel').querySelectorAll('button,select,summary,textarea')].filter(el=>!el.disabled&&el.offsetWidth);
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
// Native Android places only the controls inside the display cutout.
window.reviewCutout=values=>{
    if(!yearReview)return;
    const modal=yrEl('yearReviewModal');
    ['left','top','right','bottom'].forEach((side,i)=>{
        modal.style.setProperty('--yr-cut-'+side,(values[i]/(window.devicePixelRatio||1))+'px');
    });
};

// The preview is ephemeral. Only Save slides changes this year's private pack.
function kitError(error){
    reviewMenu(true);
    const notice=yrEl('reviewNotice');
    notice.textContent=error instanceof SyntaxError?'Invalid JSON.':error.message;
    notice.scrollIntoView({block:'nearest'});
}
function reviewKitText(){
    if(!yearReview||window.__sharedView)throw Error('Read-only list.');
    return JSON.stringify(ReviewSlides.kit(yearReview.model),null,2);
}
yrEl('reviewKitExport').onclick=async()=>{
    try{
        const blob=new Blob([reviewKitText()],{type:'application/json'});
        await saveDownload(blob,'Slide-kit-'+yearReview.model.year+'.json');
    }catch(error){kitError(error);}
};
yrEl('reviewKitText').onclick=()=>{
    try{
        const area=yrEl('reviewKitJSON');
        area.value=reviewKitText();area.focus();area.select();
    }catch(error){kitError(error);}
};
async function previewReviewSlides(input){
    const state=yearReview;
    try{
        if(!state||window.__sharedView)return;
        if(typeof input!=='string'||new Blob([input]).size>256000)throw Error('Slides file too large.');
        const data=JSON.parse(input.replace(/^\uFEFF/,''));
        if(!isRecord(data))throw Error('Choose a slides file.');
        await generateYearReview(state.model.year,data);
        if(yearReview?.model.preview)yearReview.draft=input;
        yrEl('reviewApply').focus({preventScroll:true});
    }catch(error){kitError(error);}
}
yrEl('reviewKitPreview').onclick=()=>previewReviewSlides(yrEl('reviewKitJSON').value);
yrEl('reviewKitImport').onclick=()=>yrEl('reviewSlideFile').click();
yrEl('reviewSlideFile').onchange=async e=>{
    const file=e.target.files[0],state=yearReview;e.target.value='';
    if(!file)return;
    try{
        if(file.size>256000)throw Error('Slides file too large.');
        const input=await file.text();
        if(state===yearReview)await previewReviewSlides(input);
    }catch(error){if(state===yearReview)kitError(error);}
};
yrEl('reviewDiscard').onclick=async()=>{
    const {model,draft}=yearReview;
    await generateYearReview(model.year);
    if(yearReview?.model.year===model.year&&draft){
        reviewMenu(true);
        yrEl('reviewKit').open=true;
        yrEl('reviewKitJSON').value=draft;
    }
};
function saveReviewSlides(remove){
    const {model,index}=yearReview;
    try{
        if(remove&&!confirm('Remove custom slides for '+model.year+'?'))return;
        if(!remove&&model.source&&!confirm('Replace custom slides for '+model.year+'?'))return;
        ReviewSlides.save(model,remove);
        return generateYearReview(model.year,null,remove?0:index);
    }catch(error){kitError(error);}
}
yrEl('reviewApply').onclick=()=>saveReviewSlides(false);
yrEl('reviewKitRemove').onclick=()=>saveReviewSlides(true);
yrEl('reviewKit').ontoggle=e=>{
    if(e.target.open)yrEl('reviewKitJSON').scrollIntoView({block:'nearest'});
};
