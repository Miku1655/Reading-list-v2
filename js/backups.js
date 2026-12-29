// Local snapshots are kept outside the working copy and never nested in exports.
const LibraryBackups = (() => {
    const field = document.getElementById('backupList');
    const note = document.getElementById('backupFeedback');
    let connection;
    function open() {
        if (!connection) connection = new Promise((resolve,reject) => {
            const req = indexedDB.open('reading-list-backups',1);
            req.onupgradeneeded = () => req.result.createObjectStore('copies',{keyPath:'id',autoIncrement:true});
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
        return connection;
    }
    async function run(mode, operation) {
        const db = await open();
        return new Promise((resolve,reject) => {
            const tx = db.transaction('copies',mode);
            const req = operation(tx.objectStore('copies'));
            tx.oncomplete = () => resolve(req.result);
            tx.onabort = () => reject(tx.error || Error('Backup failed.'));
        });
    }
    async function refresh(selected = field.value) {
        const copies = await run('readonly',store=>store.getAll());
        field.replaceChildren();
        for (const copy of copies.reverse()) {
            field.add(new Option(copy.label+' · '+new Date(copy.date).toLocaleString()+' · '+copy.count,copy.id));
        }
        if (!copies.length) field.add(new Option('No local backups',''));
        if (copies.some(c=>String(c.id)===String(selected))) field.value=selected;
        for (const id of ['restoreBackup','dropBackup','exportBackup']) document.getElementById(id).disabled=!field.value;
    }
    async function create(label = 'Manual') {
        requireCurrentLibrary();
        const data = createFullExport();
        const copy = {label,date:Date.now(),count:data.books.length,data};
        const id = await run('readwrite',store=>store.add(copy));
        if (label !== 'Manual') {
            const copies = await run('readonly',store=>store.getAll());
            const automatic = copies.filter(c=>c.label!=='Manual');
            for (const old of automatic.slice(0,-5)) await run('readwrite',store=>store.delete(old.id));
        }
        await refresh(id);
        return id;
    }
    async function load(id) {
        const copy=await run('readonly',store=>store.get(Number(id)));
        if (!copy) throw Error('Backup missing.');
        return copy;
    }
    async function before(label) {
        if (libraryInvalid || !books.length)return;
        const before=JSON.stringify(appStorageSnapshot());
        await create(label);
        if(before!==JSON.stringify(appStorageSnapshot()))throw Error('Local changes. Retry.');
    }
    async function restore(id) {
        const copy=await load(id);
        await before('Before restore');
        applyImportedData(copy.data);
        await refresh();
    }
    let busy=false;
    const bind = (id,fn) => document.getElementById(id).onclick = async () => {
        if (busy) return;
        busy=true;
        try { note.textContent=''; await fn(field.value); }
        catch (error) { note.textContent=error.message; }
        finally { busy=false; }
    };
    bind('makeBackup',async()=>{await create(); note.textContent='Backup saved.';});
    bind('restoreBackup',async id=>{if(confirm('Replace local library?')){await restore(id);note.textContent='Restored.';}});
    bind('dropBackup',async id=>{if(confirm('Delete this backup?')){await run('readwrite',store=>store.delete(Number(id)));await refresh();}});
    bind('exportBackup',async id=>{
        const copy=await load(id);
        await saveDownload(new Blob([JSON.stringify(copy.data)],{type:'application/json'}),'reading-list-'+copy.date+'.json');
    });
    refresh().catch(()=>{note.textContent='Local backups unavailable.';});
    return {create, before, load, restore};
})();

// Only manual writes to a selected slot. Normal cloud save leaves all slots intact.
async function cloudSlot(action) {
    if (cloudBusy || !currentUser || !userRef) return;
    const owner=currentUser.uid, slot=document.getElementById('cloudSlot').value;
    const ref=userRef.child('libraryBackups').child(slot);
    cloudBusy=true;
    try {
        if (action==='save') {
            requireCurrentLibrary();
            if (!books.length) throw Error('Library empty.');
            if (!confirm('Replace cloud backup '+slot+'?')) return;
            await ref.set({date:Date.now(),snapshot:JSON.stringify(createFullExport())});
            setCloudFeedback('Backup '+slot+' saved.');
        } else {
            const start=JSON.stringify(appStorageSnapshot());
            const copy=(await ref.once('value')).val();
            if (!copy?.snapshot) throw Error('Empty backup.');
            const data=JSON.parse(copy.snapshot);
            if(!Array.isArray(data.books))throw Error('Invalid backup.');
            if (!confirm('Restore '+data.books.length+' books • '+new Date(copy.date).toLocaleString()+'?')) return;
            await LibraryBackups.before('Before restore');
            if (owner!==currentUser?.uid || start!==JSON.stringify(appStorageSnapshot())) throw Error('Library or account changed.');
            applyImportedData(data);
            setCloudFeedback('Backup restored.');
        }
    } catch (error) { setCloudFeedback(error.message,true); }
    finally { cloudBusy=false; }
}
document.getElementById('slotSave').onclick=()=>cloudSlot('save');
document.getElementById('slotLoad').onclick=()=>cloudSlot('load');
