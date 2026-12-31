// Private, device-local artwork. This file is never included in a cloud save.
const ReviewCovers=(()=>{
    let cache;
    function parse(data){
        if(data?.format!=='reading-list-art-1'||!isRecord(data.art))throw Error('Invalid pack');
        const art=new Map();
        for(const [key,value] of Object.entries(data.art)){
            if(!/^[a-f0-9]{64}$/.test(key)||typeof value!=='string'||!/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(value))throw Error('Invalid image');
            art.set(key,value);
        }
        if(!art.size)throw Error('Empty pack');
        return art;
    }
    function local(value){
        return new Promise((resolve,reject)=>{
            const req=indexedDB.open('reading-review-images',1);
            req.onupgradeneeded=()=>req.result.createObjectStore('packs');
            req.onerror=()=>reject(req.error);
            req.onsuccess=()=>{
                const db=req.result;
                const tx=db.transaction('packs',value?'readwrite':'readonly');
                const store=tx.objectStore('packs');
                const op=value?store.put(value,'covers'):store.get('covers');
                tx.oncomplete=()=>{db.close();resolve(op.result);};
                tx.onabort=()=>{db.close();reject(tx.error);};
            };
        });
    }
    async function read(){
        const maps=[];
        if(location.hostname==='readinglist.local'){
            try{
                const r=await fetch('review-covers.json',{cache:'no-store'});
                if(r.ok)maps.push(parse(await r.json()));
            }catch{}
        }
        try{const data=await local();if(data)maps.push(parse(data));}catch{}
        return new Map(maps.flatMap(m=>[...m]));
    }
    async function get(url){
        if(typeof url!=='string'||!url.startsWith('http')||!window.crypto?.subtle)return null;
        const map=await (cache??=read());
        if(!map.size)return null;
        const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url));
        return map.get(Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join(''));
    }
    async function install(file){
        if(file.size>48000000)throw Error('Pack too large');
        const data=JSON.parse(await file.text());
        const map=parse(data);
        await local(data);
        cache=null;
        return map.size;
    }
    return {get,install};
})();

// Review state is scoped to one open year. Drawing never changes the library.
const yrEl=id=>document.getElementById(id);
let yearReview=null,reviewReturnFocus=null;
function reviewModel(year) {
    const counts=Array(12).fill(0),authors=new Map(),items=[];
    const fav=new Set((profile.favourites||[]).map(Number));
    let pages=0,reads=0;
    for(const b of readingBooks()){
        const dates=(b.reads||[]).map(r=>normalizeDate(r.finished))
            .filter(t=>t!==null && new Date(t).getFullYear()===year);
        if(!dates.length)continue;
        for(const t of dates)counts[new Date(t).getMonth()]++;
        const author=(b.author||'').trim();
        if(author)authors.set(author,(authors.get(author)||0)+dates.length);
        reads+=dates.length;
        pages+=dates.length*b.pages;
        items.push({id:b.importOrder,title:getDisplayTitle(b),author,src:b.coverUrl||'',rating:b.rating,
            dates,times:dates.length,first:Math.min(...dates),pages:b.pages});
    }
    items.sort((a,b)=>a.first-b.first||a.id-b.id);
    const ranked=items.slice().sort((a,b)=>b.rating-a.rating);
    const favourites=ranked.filter(b=>fav.has(b.id));
    const highlights=[...favourites,...ranked.filter(b=>!fav.has(b.id))].slice(0,3);
    const cards=[];
    const add=(kind,name,entries=[])=>cards.push({kind,name,entries});
    function collection(kind,name,list,size){
        for(let i=0;i<list.length;i+=size){
            const part=i/size;
            cards.push({kind,part,name:name+(list.length>size?' '+(part+1):''),entries:list.slice(i,i+size)});
        }
    }
    if(items.length){
        add('poster','Overview',highlights);
        add('first','First read',[items[0]]);
        const peak=counts.indexOf(Math.max(...counts));
        add('rhythm','By month',items.filter(b=>b.dates.some(t=>new Date(t).getMonth()===peak)).slice(0,4));
        if(favourites.length)collection('favourites','Favourites',favourites.slice(0,10),5);
        else collection('top','Highlights',ranked.slice(0,5),5);
        if(authors.size)add('authors','Authors',[...authors].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name])=>items.find(b=>b.author===name)));
        const longest=items.reduce((a,b)=>b.pages>a.pages?b:a);
        if(longest.pages)add('longest','Page count',[longest]);
        const repeated=items.filter(b=>b.times>1).sort((a,b)=>b.times-a.times);
        collection('rereads','Re-reads',repeated.slice(0,5),5);
        collection('shelf','Bookshelf',items,25);
        const last=items.reduce((a,b)=>Math.max(...a.dates)>=Math.max(...b.dates)?a:b);
        if(reads>1)add('last','Latest read',[last]);
    }
    return {year,nick:profile.nick||'',items,reads,pages,counts,authors:[...authors].sort((a,b)=>b[1]-a[1]),cards,highlights};
}

// An ordinary image may be displayed even when its host forbids reading pixels.
// Keep preview canvases separate from the origin-clean ones used for PNG.
function reviewImage(src,clean,signal,timeout=9000,noReferrer=false) {
    return new Promise(resolve=>{
        if(!src||signal.aborted)return resolve(null);
        const img=new Image();
        if(noReferrer)img.referrerPolicy='no-referrer';
        if(clean&&!src.startsWith('data:'))img.crossOrigin='anonymous';
        const finish=value=>{
            clearTimeout(timer);
            img.onload=img.onerror=null;
            signal.removeEventListener('abort',cancel);
            if(!value)img.removeAttribute('src');
            resolve(value);
        };
        const cancel=()=>finish(null);
        const timer=setTimeout(cancel,timeout);
        signal.addEventListener('abort',cancel,{once:true});
        img.onload=()=>finish(img.naturalWidth>1 && img.naturalHeight>1?img:null);
        img.onerror=cancel;
        img.src=src;
    });
}
function reviewThumbnail(img,exportable=false) {
    if(!img)return null;
    const c=document.createElement('canvas');
    const scale=Math.min(1,510/img.naturalWidth,780/img.naturalHeight);
    c.width=Math.max(1,Math.round(img.naturalWidth*scale));
    c.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx=c.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(img,0,0,c.width,c.height);
    if(exportable)ctx.getImageData(0,0,1,1);
    return c;
}
async function loadReviewCover(b,clean,signal) {
    if(!b.src)return null;
    const src=String(b.src).replace(/^http:/i,'https:');
    try{
        const copy=await ReviewCovers.get(b.src).catch(()=>null);
        let img=copy?await reviewImage(copy,true,signal):null;
        if(!img)img=await reviewImage(src,clean,signal);
        if(!img && !signal.aborted && !clean && /^https:/i.test(src)){
            // Some publishers reject a referring page.
            img=await reviewImage(src,false,signal,5000,true);
        }
        return reviewThumbnail(img,clean);
    }catch{return null;}
}
async function reviewPool(list,signal,task) {
    let next=0;
    async function worker(){
        while(next<list.length&&!signal.aborted)await task(list[next++]);
    }
    await Promise.all(Array.from({length:Math.min(list.length,6)},worker));
}
function closeYearReview() {
    yearReview?.abort.abort();
    yearReview?.page?.abort();
    yrEl('yearReviewModal').style.removeProperty('--yr-back');
    yearReview=null;
    yrEl('yearReviewModal').style.display='none';
    yrEl('yearReviewContent').replaceChildren();
    document.body.classList.remove('yr-open');
    reviewReturnFocus?.focus();
}
function openYearReview() {
    const years=Object.keys(calculatePerYear()).map(Number).sort((a,b)=>b-a);
    const select=yrEl('reviewYearSelect');
    select.replaceChildren(...years.map(y=>new Option(y,y)));
    select.disabled=!years.length;
    const current=new Date().getFullYear();
    select.value=years.includes(current)?current:years[0];
    reviewReturnFocus=document.activeElement;
    document.body.classList.add('yr-open');
    yrEl('yearReviewModal').style.display='flex';
    yrEl('closeYearReview').focus();
    return generateYearReview(Number(select.value));
}
function generateYearReview(year) {
    yearReview?.abort.abort();
    yearReview?.page?.abort();
    const model=reviewModel(Number(year));
    yearReview={model,abort:new AbortController(),index:0,busy:false};
    yrEl('reviewNotice').textContent='';
    reviewMenu(false);
    yrEl('yearReviewContent').replaceChildren();
    yrEl('reviewMore').hidden=!model.cards.length;
    yrEl('reviewChapters').replaceChildren();
    yrEl('exportReviewPNG').disabled=false;
    yrEl('exportReviewPNG').textContent='Save PNG';
    if(!model.cards.length){
        yrEl('yearReviewContent').textContent='No finished reads.';
        return;
    }
    yrEl('reviewChapters').replaceChildren(...model.cards.map((card,i)=>{
        const btn=document.createElement('button');
        btn.title=card.name;btn.setAttribute('aria-label',card.name);btn.onclick=()=>showReviewCard(i);
        return btn;
    }));
    return showReviewCard(0);
}
async function showReviewCard(index) {
    const state=yearReview,card=state?.model.cards[index];
    if(!card)return;
    state.page?.abort();
    state.page=new AbortController();
    const {signal}=state.page;
    yrEl('yearReviewContent').style.setProperty('--yr-x',index<state.index?'-22px':'22px');
    state.index=index;
    const canvas=document.createElement('canvas');
    canvas.width=1080;canvas.height=1440;
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',reviewDescription(state.model,card));
    const ctx=canvas.getContext('2d'),art=new Map();
    const paint=()=>ReviewArt.draw(ctx,state.model,card,art);
    const area=yrEl('yearReviewContent');
    const reveal=()=>{
        if(signal.aborted)return;
        paint();
        if(area.firstChild!==canvas)area.replaceChildren(canvas);
    };
    const timeout=setTimeout(reveal,720);
    signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true});
    const modal=yrEl('yearReviewModal');
    modal.style.removeProperty('--yr-back');
    yrEl('reviewPosition').textContent=(index+1)+' / '+state.model.cards.length;

    const buttons=yrEl('reviewChapters').children;
    for(const [i,btn] of Array.from(buttons).entries())btn.setAttribute('aria-current',String(i===index));
    Array.from(buttons).forEach((btn,i)=>btn.classList.toggle('done',i<index));
    let frame=0;
    await reviewPool(card.entries,signal,async b=>{
        const img=await loadReviewCover(b,false,signal);
        if(!img||signal.aborted)return;
        art.set(b.id,img);
        if(b===card.entries[0]){try{modal.style.setProperty('--yr-back','url("'+img.toDataURL("image/jpeg",.55)+'")');}catch{}}
        if(canvas.isConnected&&!frame)frame=requestAnimationFrame(()=>{frame=0;if(!signal.aborted)paint();});
    });
    clearTimeout(timeout);cancelAnimationFrame(frame);reveal();
}
function reviewDescription(model,card) {
    const summary=[model.year,card.name,model.reads+' books',model.pages+' pages'];
    if(card.kind==='authors')summary.push(...model.authors.slice(0,5).map(([name,n])=>name+' '+n));
    if(card.kind==='rhythm')summary.push(...model.counts.map((n,i)=>ReviewArt.months[i]+' '+n));
    for(const b of card.entries)summary.push(b.title+' by '+b.author);
    return summary.join(', ');
}

// Export single cards at 2x, or a bounded contact sheet for the full year.
async function captureCleanPanel(layout='current',state=yearReview) {
    if(!state?.model.cards.length)throw Error('No finished reads.');
    const {model,abort,index}=state,signal=abort.signal;
    const cards=layout==='all'?model.cards:[model.cards[layout==='poster'?0:index]];
    const cols=cards.length===1?1:cards.length<=12?(cards.length%3===0?3:2):Math.ceil(Math.sqrt(cards.length*.65));
    const rows=Math.ceil(cards.length/cols);
    const unit=Math.floor(Math.min(cards.length===1?2160:1080,8000/cols,6000/rows,Math.sqrt(10000000/(cols*rows)))/3)*3;
    const canvas=document.createElement('canvas');
    canvas.width=unit*cols;canvas.height=unit*4/3*rows;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#121516';ctx.fillRect(0,0,canvas.width,canvas.height);
    const failed=new Set(),reuse=new Map();
    for(const [i,card] of cards.entries()){
        const art=new Map();
        await reviewPool(card.entries,signal,async b=>{
            const img=reuse.get(b.id)||await loadReviewCover(b,true,signal);
            if(img){
                art.set(b.id,img);
                if(card.kind!=='shelf')reuse.set(b.id,img);
            }else if(b.src)failed.add(b.id);
        });
        if(signal.aborted)throw Error('Cancelled');
        ctx.save();
        const rowSize=Math.min(cols,cards.length-Math.floor(i/cols)*cols);
        ctx.translate((i%cols+(cols-rowSize)/2)*unit,Math.floor(i/cols)*unit*4/3);
        ctx.scale(unit/1080,unit/1080);
        ctx.beginPath();ctx.rect(0,0,1080,1440);ctx.clip();
        ReviewArt.draw(ctx,model,card,art);
        ctx.restore();
    }
    canvas.dataset.unavailable=failed.size;
    return canvas;
}
async function exportReviewAsPNG(){
    const state=yearReview;
    if(!state||state.busy)return;
    const btn=yrEl('exportReviewPNG'),notice=yrEl('reviewNotice');
    const layout=yrEl('reviewExportType').value;
    const name=layout==='current'?String(state.index+1).padStart(2,'0')+'-'+state.model.cards[state.index].kind:layout;
    btn.disabled=state.busy=true;
    notice.textContent='';btn.textContent='Saving…';
    try{
        const canvas=await captureCleanPanel(layout,state);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(!blob)throw Error('PNG unavailable');
        if(state!==yearReview)return;
        await saveDownload(blob,'Year-in-Review-'+state.model.year+'-'+name+'.png');
        if(+canvas.dataset.unavailable)notice.textContent='Title cards in PNG · '+canvas.dataset.unavailable+' unavailable covers.';
    }catch{
        if(state===yearReview)notice.textContent='PNG failed. Try one card.';
    }finally{
        if(state===yearReview){btn.disabled=state.busy=false;btn.textContent='Save PNG';}
    }
}
