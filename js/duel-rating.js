// Confirmed placements determine order. Partial comparisons supply estimates.
// An insertion searches gaps [lo, hi], including both ends of the table.
const DuelRating = (() => {
    const VERSION = 3;
    const validId = id => Number.isSafeInteger(id) && id > 0;
    const ids = list => [...new Set((Array.isArray(list) ? list : []).filter(validId))];
    function decode(data) {
        const blacklist = ids((Array.isArray(data.blacklist)?data.blacklist:[]).map(Number));
        if (data.ratingVersion>VERSION) throw Error('Newer Duel format. Update the app.');
        if (data.ratingVersion !== VERSION) {
            const old = Object.keys(data).some(key=>!['blacklist','ratingVersion'].includes(key)&&Object.keys(data[key]||{}).length);
            return {ratingVersion:VERSION,blacklist,order:[],pairs:{},sessions:[],moves:0,
                archive:old ? JSON.stringify(data) : null};
        }
        const order = ids(data.order);
        if (data.order != null && (!Array.isArray(data.order) || data.order.length!==order.length)) throw Error('Invalid Duel order.');
        const pairs = {};
        for (const p of Object.values(data.pairs||{})) {
            if (!validId(p?.a) || !validId(p?.b) || p.a===p.b || ![0,1].includes(p.score)) continue;
            pairs[pairKey(p.a,p.b)] = {a:p.a,b:p.b,score:p.score,at:Number(p.at)||0};
            if(Number.isInteger(p.group)&&p.group>=2&&p.group<=10)pairs[pairKey(p.a,p.b)].group=p.group;
        }
        // 1.3.0 called multi-step placement Hand. Resume it with its original rules.
        let turn=data.turn || null;
        if(turn?.mode==='hand') {
            turn=Array.isArray(turn.base) ? {...turn,mode:'precision'} : {...turn,queue:Array.isArray(turn.queue)?turn.queue:[]};
        }
        if(turn?.mode==='review' && !Array.isArray(turn.skip))turn={...turn,skip:[]};
        return {ratingVersion:VERSION,order,blacklist,pairs,seeds:ids(data.seeds).filter(id=>order.includes(id)),archive:typeof data.archive==='string'?data.archive:null,
            moves:Math.max(0,Number(data.moves)||0),sessions:Array.isArray(data.sessions)?data.sessions.filter(x=>x && typeof x==='object'):[],
            turn};
    }
    function pairKey(a,b) { return Math.min(a,b)+':'+Math.max(a,b); }
    function record(state,winner,loser,group=1) {
        const a=Math.min(winner,loser), b=Math.max(winner,loser);
        state.pairs[pairKey(a,b)]={a,b,score:winner===a?1:0,at:state.moves};
        if(group>1)state.pairs[pairKey(a,b)].group=group;
    }
    // A gap is bounded by the actual opponents, not a score saved on vote day.
    // Recompute after any change of order. Conflicting evidence reopens the search.
    function bounds(state,id,base) {
        let lo=0,hi=base.length;
        for(let i=0;i<base.length;i++) {
            const p=state.pairs[pairKey(id,base[i])];
            if(!p)continue;
            if((p.score?p.a:p.b)===id)hi=Math.min(hi,i);
            else lo=i+1;
        }
        return lo>hi?{lo:0,hi:base.length,conflict:true}:{lo,hi};
    }
    // Fit logistic Elo odds to the latest result per pair, with a neutral prior.
    // A single hand is correlated evidence: all its comparisons share one vote.
    // Project the anchors onto their chosen order by pooling adjacent violations.
    function estimate(state,order,waiting) {
        const eligible=new Set([...order,...waiting]),seen=new Set(),pairs=[];
        for(const p of Object.values(state.pairs)) {
            if(!eligible.has(p.a)||!eligible.has(p.b))continue;
            const a=p.score?p.a:p.b,b=p.score?p.b:p.a;
            pairs.push([a,b,1/(p.group||1)]);
            seen.add(a);seen.add(b);
        }
        const loose=waiting.filter(id=>seen.has(id)),ids=[...order,...loose];
        const ratings=new Map(ids.map(id=>[id,0])),mass=new Map(ratings);
        for(const [a,b,w] of pairs)for(const id of [a,b])mass.set(id,mass.get(id)+w);
        const limits=new Map(loose.map(id=>[id,bounds(state,id,order)]));
        // A diagonal upper bound on the logistic Hessian gives a stable step
        // even for an anchor which has faced hundreds of challengers.
        const precision=0.45,scale=400/Math.LN10;
        const weights=new Map(ids.map(id=>[id,precision+mass.get(id)/2]));
        for(let step=0;step<80;step++) {
            const gradient=new Map(ids.map(id=>[id,-precision*ratings.get(id)]));
            for(const [a,b,w] of pairs) {
                const delta=w/(1+Math.exp(ratings.get(a)-ratings.get(b)));
                gradient.set(a,gradient.get(a)+delta);
                gradient.set(b,gradient.get(b)-delta);
            }
            const values=new Map(ids.map(id=>[id,ratings.get(id)+gradient.get(id)/weights.get(id)]));
            const blocks=[];
            for(const id of order) {
                const w=weights.get(id);
                let block={sum:values.get(id)*w,w,n:1};
                while(blocks.length) {
                    const last=blocks.at(-1);
                    if(last.sum/last.w>=block.sum/block.w)break;
                    blocks.pop();block.sum+=last.sum;block.w+=last.w;block.n+=last.n;
                }
                blocks.push(block);
            }
            let index=0,change=0;
            for(const block of blocks)for(let i=0;i<block.n;i++)values.set(order[index++],block.sum/block.w);
            for(const id of ids) {
                change=Math.max(change,Math.abs(values.get(id)-ratings.get(id)));
                ratings.set(id,values.get(id));
            }
            if(change<0.00001)break;
        }
        const elo=new Map(ids.map(id=>[id,Math.round(1500+scale*ratings.get(id))]));
        const gaps=Array.from({length:order.length+1},()=>[]);
        for(const id of loose) {
            const {lo,hi}=limits.get(id);
            let gap=lo;
            while(gap<hi && ratings.get(order[gap])>=ratings.get(id))gap++;
            if(lo)elo.set(id,Math.min(elo.get(id),elo.get(order[lo-1])));
            if(hi<order.length)elo.set(id,Math.max(elo.get(id),elo.get(order[hi])));
            gaps[gap].push(id);
        }
        const rows=[];
        for(const [i,group] of gaps.entries()) {
            group.sort((a,b)=>elo.get(b)-elo.get(a)||limits.get(a).lo-limits.get(b).lo||a-b);
            rows.push(...group);
            if(i<order.length)rows.push(order[i]);
        }
        return {rows,elo,limits};
    }
    // Only show bounds from recorded comparisons. Neighbouring rows alone
    // are not evidence, especially immediately after a random deal.
    function opponentRanges(state,order) {
        const index=new Map(order.map((id,i)=>[id,i])),ranges=new Map();
        for(const p of Object.values(state.pairs)) {
            const winner=p.score?p.a:p.b,loser=p.score?p.b:p.a;
            if(!index.has(winner)||!index.has(loser))continue;
            const win=ranges.get(winner)||{},loss=ranges.get(loser)||{};
            if(!win.lower||index.get(loser)<index.get(win.lower))win.lower=loser;
            if(!loss.upper||index.get(winner)>index.get(loss.upper))loss.upper=winner;
            if(index.get(winner)>index.get(loser))win.conflict=loss.conflict=true;
            ranges.set(winner,win);ranges.set(loser,loss);
        }
        return ranges;
    }
    function positionScore(index,count) {
        return count<2 ? null : 100*(1-index/(count-1));
    }
    // Probe the two neighbours first when reassessing a known title.
    // Once outside the old position, double the step until a bound is found.
    function probes(t) {
        const {lo,hi,focus,stride}=t;
        if (lo>=hi) return [];
        if (t.mode==='place' && Number.isInteger(focus)) {
            if (!stride) return [focus-1,focus].filter(i=>i>=lo && i<hi);
            if (stride>0) return [Math.min(hi-1,lo+stride-1)];
            return [Math.max(lo,hi+stride)];
        }
        const count=Math.min(t.mode==='single'?1:t.width||3,hi-lo);
        return Array.from({length:count},(_,i)=>lo+Math.floor((i+1)*(hi-lo)/(count+1)));
    }
    function choose(t,gap) {
        const picks=probes(t);
        if (!picks.length || !Number.isInteger(gap) || gap<0 || gap>picks.length) throw Error('Invalid choice.');
        const next={...t};
        if (gap>0) next.lo=picks[gap-1]+1;
        if (gap<picks.length) next.hi=picks[gap];
        if (Number.isInteger(t.focus)) {
            const sign=gap===0?-1:1;
            if (t.stride && Math.sign(t.stride)!==sign) {
                delete next.focus; delete next.stride;
            } else next.stride=sign*(t.stride?Math.abs(t.stride)*2:1);
        }
        return next;
    }
    // A neighbouring pair with conflicting or missing evidence is checked first.
    // Within each class, prioritise the least recently seen, avoiding repeats.
    function weakest(order,state,start,end,skip=[]) {
        const rows=[],ignored=new Set(skip);
        for (let i=start;i<end-1;i++) {
            const a=order[i],b=order[i+1], key=pairKey(a,b), p=state.pairs[key];
            if (ignored.has(key)) continue;
            const winner=p && (p.score?p.a:p.b);
            rows.push({a,b,i,priority:!p?1:winner===a?2:0,at:p?.at||0});
        }
        return rows.sort((a,b)=>a.priority-b.priority || a.at-b.at || a.i-b.i)[0];
    }
    return {VERSION,bounds,opponentRanges,estimate,decode,ids,positionScore,probes,choose,weakest,record,pairKey};
})();
