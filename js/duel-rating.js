// The order is authoritative. A book outside the table has no score.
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
        }
        return {ratingVersion:VERSION,order,blacklist,pairs,archive:typeof data.archive==='string'?data.archive:null,
            moves:Math.max(0,Number(data.moves)||0),sessions:Array.isArray(data.sessions)?data.sessions.filter(x=>x && typeof x==='object'):[],
            turn:data.turn?.mode==='review'?{...data.turn,skip:Array.isArray(data.turn.skip)?data.turn.skip:[]}:data.turn||null};
    }
    function pairKey(a,b) { return Math.min(a,b)+':'+Math.max(a,b); }
    function record(state,winner,loser) {
        const a=Math.min(winner,loser), b=Math.max(winner,loser);
        state.pairs[pairKey(a,b)]={a,b,score:winner===a?1:0,at:state.moves};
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
    return {VERSION,decode,ids,positionScore,probes,choose,weakest,record,pairKey};
})();
