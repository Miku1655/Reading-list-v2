// One normalizer for local data, imports, cloud snapshots and editor drafts.
const NEXT_ID_KEY = 'reading_next_id';
let librarySource = null, libraryInvalid = false;
function validBookId(value) {
    return (typeof value === 'number' || typeof value === 'string' && /^\d+$/.test(value))
        && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}
function nextBookId(list, floor = 1, reserved = []) {
    const ids = new Set([...list.map(b => b.importOrder), ...reserved].filter(validBookId).map(Number));
    let next = validBookId(floor) ? Number(floor) : 1;
    for (const id of ids) if (id >= next && id < Number.MAX_SAFE_INTEGER) next = id + 1;
    while (ids.has(next)) next = next === Number.MAX_SAFE_INTEGER ? 1 : next + 1;
    return next;
}
function duelBookIds(data) {
    const ids = [...(Array.isArray(data?.order)?data.order:[]), ...Object.keys(data?.bookStats || {}), ...(Array.isArray(data?.blacklist) ? data.blacklist : [])];
    for (const p of Object.values(data?.pairs || {})) if (p) ids.push(p.a, p.b);
    return ids;
}
function normalizeProfile(value) {
    const p = isRecord(value) ? {...value} : {};
    for (const key of ['nick','bio','picture']) if (p[key]!=null && typeof p[key]!=='string') delete p[key];
    p.favourites = [...new Set((Array.isArray(p.favourites) ? p.favourites : []).filter(validBookId).map(Number))];
    p.favouriteSeries = Array.isArray(p.favouriteSeries) ? p.favouriteSeries.filter(x => typeof x === 'string') : [];
    return p;
}
function normalizeBooks(input, floor = 1, reserved = []) {
    if (!Array.isArray(input) || input.some(b => !isRecord(b))) throw Error('Invalid book list.');
    const used = new Set(), quoteIds = new Set();
    let next = nextBookId(input, floor, reserved);
    const allIds = new Set([...input.map(b=>b.importOrder), ...reserved].filter(validBookId).map(Number));
    return input.map(original => {
        const b = JSON.parse(JSON.stringify(original));
        let id = Number(b.importOrder);
        if (!validBookId(b.importOrder) || used.has(id)) {
            while (allIds.has(next)) next = next === Number.MAX_SAFE_INTEGER ? 1 : next + 1;
            id = next; allIds.add(id);
        }
        used.add(id); b.importOrder = id;
        for (const key of ['title','author','notes','series','language','country','genre','publisher','format']) b[key] = String(b[key] ?? '');
        for (const key of ['tags','shelves','additionalAuthors']) b[key] = Array.isArray(b[key]) ? b[key].filter(v => typeof v === 'string') : [];
        const rows = key => (Array.isArray(b[key]) ? b[key] : isRecord(b[key]) ? Object.values(b[key]) : []).filter(isRecord);
        b.reads = rows('reads').map(r => ({...r, started:normalizeDate(r.started), finished:normalizeDate(r.finished), currentPage:Math.max(0, Math.trunc(Number(r.currentPage)||0))}));
        b.quotes = rows('quotes').map((q,i) => {
            let uid = q.id;
            if (!['string','number'].includes(typeof uid) || !uid || quoteIds.has(String(uid))) {
                uid = 'q-' + id + '-' + i;
                while (quoteIds.has(uid)) uid += '-';
            }
            quoteIds.add(String(uid));
            return {...q, id:uid, text:String(q.text ?? ''), date:normalizeDate(q.date), page:Number(q.page)||null};
        });
        b.emojis = rows('emojis').map(e => ({...e,emoji:String(e.emoji ?? ''),page:Number(e.page)||null}));
        b.altTitles = isRecord(b.altTitles) ? Object.fromEntries(Object.entries(b.altTitles).map(([k,v]) => [k, v == null ? null : String(v)])) : {};
        b.rating = Math.max(0, Math.min(5, Math.round(Number(b.rating)||0)));
        b.pages = Math.max(0, Number(b.pages)||0);
        for (const key of ['year','seriesNumber']) b[key] = b[key] != null && b[key] !== '' && Number.isFinite(Number(b[key])) ? Number(b[key]) : null;
        b.dateAdded = normalizeDate(b.dateAdded) ?? Date.now();
        b.exclusiveShelf = ['read','currently-reading','to-read','dnf','owned-only'].includes(b.exclusiveShelf) ? b.exclusiveShelf : 'to-read';
        if (b.exclusiveShelf === 'owned-only') b.owned = true;
        if (b.coverUrl && !/^(https?:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/i.test(b.coverUrl)) b.coverUrl = null;
        return b;
    });
}
function readLibrary() {
    librarySource = localStorage.getItem(STORAGE_KEY);
    libraryInvalid = false;
    try {
        const reserved = duelBookIds(readStoredJSON(BATTLE_KEY, {}));
        const floor = localStorage.getItem(NEXT_ID_KEY);
        books = normalizeBooks(JSON.parse(librarySource ?? '[]'), floor, reserved);
        nextImportOrder = nextBookId(books, floor, reserved);
    } catch {
        libraryInvalid = true;
        books = [];
        alert('Unreadable library. Restore a backup in Options.');
    }
}
function requireCurrentLibrary(replacing = false) {
    if (window.__sharedView) throw Error('Read-only list.');
    if (libraryInvalid && !replacing) throw Error('Restore a backup first.');
    if (localStorage.getItem(STORAGE_KEY) !== librarySource) throw Error('Library changed in another window. Reload first.');
}
// Stage the replacement before changing live state. Roll back synchronous quota failures.
function commitLibrary(list, extras = {}, replacing = false, floor = nextImportOrder) {
    requireCurrentLibrary(replacing);
    const ids = new Set(list.map(b => b.importOrder));
    if (ids.size !== list.length || [...ids].some(id => !validBookId(id))) throw Error('Invalid book IDs.');
    const next = nextBookId(list, floor);
    const serialized = JSON.stringify(list);
    const writes = {...extras, [NEXT_ID_KEY]:String(next), [STORAGE_KEY]:serialized};
    const undo = [];
    try {
        for (const [key,value] of Object.entries(writes)) {
            const previous = localStorage.getItem(key);
            if (previous === value) continue;
            localStorage.setItem(key, value);
            undo.push([key,previous]);
        }
    } catch (error) {
        for (const [key,value] of undo.reverse()) {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key,value);
        }
        throw Error(error.name === 'QuotaExceededError' ? 'Storage full. Export a backup.' : 'Save failed.');
    }
    librarySource = serialized; libraryInvalid = false;
    books = list; nextImportOrder = next;
    cachedPositions={};
}
function saveBooksToLocal() {
    try { commitLibrary(books); }
    catch (error) { readLibrary(); renderAll(); alert(error.message); throw error; }
}
function applyImportedData(data) {
    if (!isRecord(data) || !Array.isArray(data.books)) throw Error('Missing book list.');
    if (!data.books.length && books.length && !confirm('Replace this library with an empty list?'))throw Error('Cancelled.');
    const extra = {};
    for (const [key,value] of Object.entries(isRecord(data.storage) ? data.storage : {})) {
        if (!/^reading_|^(settings|quotesSortMode)$/.test(key) || typeof value !== 'string') continue;
        if ([STORAGE_KEY,PROFILE_KEY,GOALS_KEY,SHELF_COLORS_KEY,CHALLENGES_KEY,'reading_before_cloud_load','reading_battle_before_preferences_v2',SHARE_KEY].includes(key)) continue;
        extra[key] = value;
    }
    const duel = extra[BATTLE_KEY] ? JSON.parse(extra[BATTLE_KEY]) : data.battleData ?? {};
    if (!isRecord(duel)) throw Error('Invalid Duel data.');
    extra[BATTLE_KEY] = JSON.stringify(DuelRating.decode(duel));
    const reserved = duelBookIds(duel);
    const list = normalizeBooks(data.books,extra[NEXT_ID_KEY],reserved);
    const floor = nextBookId(list,extra[NEXT_ID_KEY],reserved);
    extra[PROFILE_KEY] = JSON.stringify(normalizeProfile(data.profile));
    extra[GOALS_KEY] = JSON.stringify(normalizeGoals(data.goals));
    extra[SHELF_COLORS_KEY] = JSON.stringify(normalizeShelfColors(data.shelfColors));
    extra[CHALLENGES_KEY] = JSON.stringify(normalizeChallenges(data.challenges));
    commitLibrary(list,extra,true,floor);
    clearDuelView();
    loadLocalData(); loadBattleData(); renderAll();
}

function readingBooks() { return books.filter(b=>b.exclusiveShelf!=="owned-only"); }
