// One atomic snapshot contains the library, covers and every local preference.
let cloudBusy=false;
function cloudSnapshot() {
    requireCurrentLibrary();
    const full=createFullExport(),covers=Object.create(null);
    const duel=readDuel(); delete full.storage[BATTLE_KEY];
    for(const book of books)if(book.coverUrl)covers[book.importOrder]=book.coverUrl;
    // Firebase compat traverses data with the object's hasOwnProperty method.
    // Normalize the complete payload to JSON objects before handing it to the SDK.
    return JSON.parse(JSON.stringify({schemaVersion:3,savedAt:Date.now(),books:full.books,profile:full.profile,goals:full.goals,
        challenges:full.challenges,shelfColors:full.shelfColors,battleData:duel,
        appStorage:full.storage,covers:Object.keys(covers).length?covers:null,
        battleRankingLimit:localStorage.getItem(BATTLE_LIMIT_KEY)||'20',battleComplexMode:localStorage.getItem(BATTLE_COMPLEX_KEY)||'off',
        settings:{showNumbers:document.getElementById('showNumbers').checked,minAuthorBooks,showCoversTimeline:showCoversInTimeline,
            showYearGoalProgress,hideToReadExceptOwnShelf,titleLangPref:localStorage.getItem(TITLE_LANG_KEY)||'original'}}));
}
function restoreCloudSnapshot(data) {
    if(!isRecord(data))throw Error('No library is saved in this account.');
    const bookList=Array.isArray(data.books)?data.books:isRecord(data.books)?Object.values(data.books):null;
    if(!bookList)throw Error('This cloud snapshot has no valid book list. Local data was kept.');
    if(bookList.some(book=>!isRecord(book)))throw Error("Invalid cloud library.");
    const covers=isRecord(data.covers)||Array.isArray(data.covers)?data.covers:{};
    const restored={...data,books:bookList.map(book=>{
        const copy={...book},legacy=covers[book.importOrder];
        // Old separate cover saves could be newer than the ordinary book save.
        if(data.schemaVersion!==3&&typeof legacy==='string'&&legacy)copy.coverUrl=legacy;
        return copy;
    }),storage:isRecord(data.appStorage)?{...data.appStorage}:{}};
    const cloudSettings=data.settings||{};
    const preferences={showNumbers:SHOW_NUM_KEY,minAuthorBooks:MIN_AUTHOR_BOOKS_KEY,showCoversTimeline:SHOW_COVERS_TIMELINE_KEY,
        showYearGoalProgress:SHOW_YEAR_GOAL_PROGRESS_KEY,hideToReadExceptOwnShelf:HIDE_TO_READ_KEY};
    const useLegacy=key=>data.schemaVersion!==3||typeof restored.storage[key]!=='string';
    for(const [field,key] of Object.entries(preferences))if(cloudSettings[field]!==undefined&&useLegacy(key))restored.storage[key]=JSON.stringify(cloudSettings[field]);
    if(cloudSettings.titleLangPref!==undefined&&useLegacy(TITLE_LANG_KEY))restored.storage[TITLE_LANG_KEY]=String(cloudSettings.titleLangPref);
    if(isRecord(data.battleData))restored.storage[BATTLE_KEY]=JSON.stringify(data.battleData);
    else if(typeof restored.storage[BATTLE_KEY]!=='string')restored.storage[BATTLE_KEY]=JSON.stringify({sessions:[],bookStats:{},blacklist:[],pairs:{},ratingVersion:DuelRating.VERSION});
    if(data.battleRankingLimit&&useLegacy(BATTLE_LIMIT_KEY))restored.storage[BATTLE_LIMIT_KEY]=String(data.battleRankingLimit);
    if(data.battleComplexMode&&useLegacy(BATTLE_COMPLEX_KEY))restored.storage[BATTLE_COMPLEX_KEY]=String(data.battleComplexMode);
    // Keep a recoverable local snapshot before replacing the library.
    if (!libraryInvalid) {
        try { localStorage.setItem('reading_before_cloud_load',JSON.stringify(createFullExport())); }
        catch (error) { if (error.name!=='QuotaExceededError') throw error; localStorage.removeItem('reading_before_cloud_load'); }
    }
    applyImportedData(restored);
}
function setCloudFeedback(message,error=false) {
    const element=document.getElementById('cloudFeedback');
    if(element){element.textContent=message;element.dataset.error=String(error);}
}
async function syncCloud(direction) {
    if(cloudBusy)return;
    if(!currentUser||!userRef){setCloudFeedback('Sign in before using cloud save.',true);return;}
    const saving=direction==='save';
    if(!confirm(saving?'Replace the cloud library, covers and settings with this device’s data?':'Replace this device’s library, covers and settings with the cloud save? A local recovery copy will be kept.'))return;
    const ref=userRef,uid=currentUser.uid;cloudBusy=true;
    for(const id of ['saveCloudBtn','loadCloudBtn'])document.getElementById(id).disabled=true;
    setCloudFeedback(saving?'Saving library, covers and settings…':'Loading library, covers and settings…');
    try {
        if(saving){
            if(!books.length)throw Error('Library empty.');
            const before=JSON.stringify(appStorageSnapshot());
            await ref.update(cloudSnapshot());
            if(currentUser?.uid!==uid)throw Error('Account changed.');
            setCloudFeedback(before===JSON.stringify(appStorageSnapshot())?'Saved.':'Newer local changes. Save again.');
        }
        else {const start=JSON.stringify(appStorageSnapshot());const snap=await ref.once('value');await LibraryBackups.before('Before load');if(start!==JSON.stringify(appStorageSnapshot()))throw Error('Local changes. Retry.');if(currentUser?.uid!==uid)throw Error('Account changed during loading. Local data was kept.');restoreCloudSnapshot(snap.val());setCloudFeedback('Loaded.');}
        if(saving&&typeof publishProfile==='function')Promise.resolve(publishProfile()).catch(()=>{});
    }catch(error){setCloudFeedback((saving?'Save':'Load')+' failed: '+error.message,true);}
    finally{cloudBusy=false;for(const id of ['saveCloudBtn','loadCloudBtn'])document.getElementById(id).disabled=false;}
}
