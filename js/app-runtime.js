// Shared data and platform helpers. No account credentials are included in backups.
function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function readStoredJSON(key, fallback) {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    try { const value = JSON.parse(raw); return value === null ? fallback : value; }
    catch (error) {
        console.warn('Unreadable local value, retained for recovery:', key);
        return fallback;
    }
}
function isRecord(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
function normalizeDate(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'string' && /^\d{4}[-/]\d{2}[-/]\d{2}$/.test(value)) {
        const [year,month,day]=value.split(/[-/]/).map(Number);
        const date=new Date(year,month-1,day);
        return date.getMonth()===month-1 && date.getDate()===day ? date.getTime() : null;
    }
    const number = typeof value === 'number' || /^\d{11,13}$/.test(value) ? Number(value) : Date.parse(String(value).replace(/(\d+)(st|nd|rd|th)/g, '$1'));
    return Number.isFinite(number) && Number.isFinite(new Date(number).getTime()) ? number : null;
}
function localDateInput(value) {
    const date = new Date(value);
    if (value == null || !Number.isFinite(date.getTime())) return '';
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
function appStorageSnapshot() {
    const snapshot = {};
    for (const key of Object.keys(localStorage)) if (/^reading_|^(settings|quotesSortMode)$/.test(key)) snapshot[key] = localStorage.getItem(key);
    return snapshot;
}
function createFullExport() {
    const storage=appStorageSnapshot();
    for (const key of [STORAGE_KEY,PROFILE_KEY,GOALS_KEY,CHALLENGES_KEY,SHELF_COLORS_KEY,SHARE_KEY]) delete storage[key];
    // Retain a damaged raw Duel entry in recovery copies. Cloud saves validate it separately.
    try { storage[BATTLE_KEY]=JSON.stringify(readDuel()); } catch {}

    delete storage.reading_before_cloud_load;delete storage.reading_battle_before_preferences_v2;
    return {format:'reading-list-v2', version:2, exportedAt:new Date().toISOString(), books, profile, goals, shelfColors, challenges, storage};
}
function normalizeChallenges(input) {
    const ids = new Set();
    return (Array.isArray(input) ? input : []).filter(isRecord).map((c,index) => {
        let id = Number(c.id);
        if (!Number.isSafeInteger(id) || ids.has(id)) id = Date.now() + index;
        while(ids.has(id))id++;
        ids.add(id);
        return {...c, id, name:String(c.name ?? ''), description:String(c.description ?? ''), value:String(c.value ?? ''), type:['author','tag','genre','country','language','shelf','series'].includes(c.type) ? c.type : 'tag', targetCount:Math.max(1,Number(c.targetCount)||1), year:Number(c.year)||null};
    });
}
function normalizeGoals(value) {
    if (!isRecord(value)) return {};
    const result = {};
    const numbers = v => ({books:Math.max(0,Number(v?.books)||0),pages:Math.max(0,Number(v?.pages)||0)});
    for (const [key,goal] of Object.entries(value)) if (/^\d{1,4}$/.test(key) && isRecord(goal)) {
        result[key] = {...goal, ...numbers(goal)};
        if (isRecord(goal.shelves)) result[key].shelves=Object.fromEntries(Object.entries(goal.shelves).map(([s,g])=>[s,numbers(g)]));
    }
    return result;
}
function normalizeShelfColors(value) {
    return isRecord(value) ? Object.fromEntries(Object.entries(value).filter(([k,v])=>typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v))) : {};
}
function shareLinkUrl(id) { return `https://miku1655.github.io/Reading-list-v2/?view=${encodeURIComponent(id)}`; }
async function saveDownload(blob, filename) {
    if (window.ReadingListNative || window.chrome?.webview) {
        const reader = new FileReader();
        reader.onload = () => {
            const data = String(reader.result).split(',')[1];
            if (window.ReadingListNative) ReadingListNative.saveFile(filename, blob.type || 'application/octet-stream', data);
            else chrome.webview.postMessage({type:'saveFile',filename,mime:blob.type,data});
        };
        reader.onerror = () => alert('Could not prepare this file. Please try again.');
        reader.readAsDataURL(blob); return;
    }
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}
window.handleNativeBack = function() {
    if (document.body.classList.contains('mobile-menu-open')) { document.querySelector('.mobile-menu-close')?.click(); return true; }
    const review = document.getElementById('yearReviewModal');
    if (review && review.style.display !== 'none') { if(yrEl('reviewFooter').hidden)closeYearReview();else reviewMenu(false); return true; }
    const edit = document.getElementById('editModal');
    if (edit && edit.style.display !== 'none') { requestCloseEditor(); return true; }
    if (duelPlaying && battleView==='play' && document.getElementById('tab-battle').classList.contains('active')) {duelPlaying=false;renderBattlePlay();return true;}
    if (window.__sharedView) { location.href = location.pathname; return true; }
    if (!document.getElementById('tab-list').classList.contains('active')) { switchTab('list'); return true; }
    return false;
};
(function() {
    let backupTimer;
    function backup() {
        if (window.__sharedView) return;
        const data = JSON.stringify(appStorageSnapshot());
        if (window.ReadingListNative) ReadingListNative.backup(data);
        else if (window.chrome?.webview) chrome.webview.postMessage({type:'backup',data});
    }
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key,value) {
        originalSet.call(this,key,value);
        if (this === localStorage) { clearTimeout(backupTimer); backupTimer = setTimeout(backup,500); }
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) backup(); });
    window.addEventListener('pagehide',backup);
})();
