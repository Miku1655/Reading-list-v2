function parseCSVRows(text) {
    text = String(text).replace(/^\uFEFF/, '');
    const rows = []; let row = [], field = '', quoted = false;
    for (let i=0; i<text.length; i++) {
        const c=text[i];
        if (c === '"') {
            if (quoted && text[i+1] === '"') { field += '"'; i++; }
            else quoted = !quoted;
        } else if (c === ',' && !quoted) { row.push(field); field=''; }
        else if ((c === '\n' || c === '\r') && !quoted) {
            if (c === '\r' && text[i+1] === '\n') i++;
            row.push(field); if (row.some(v=>v.trim())) rows.push(row); row=[]; field='';
        } else field += c;
    }
    if (quoted) throw new Error('Unclosed quote in CSV.');
    row.push(field); if (row.some(v=>v.trim())) rows.push(row);
    return rows;
}
function parseCSVLine(line) { return parseCSVRows(line)[0] || []; }
function parseCSV(text) {
    try {
        const rows = parseCSVRows(text);
        if (!rows.length) throw new Error('Empty file.');
        const headers=rows[0].map(v=>v.trim().toLowerCase());
        const index=name=>headers.indexOf(name.toLowerCase());
        const titleIndex=index('Title') < 0 ? index('Book Title') : index('Title');
        if (titleIndex < 0) throw new Error('CSV is missing a Title column.');
        const result=[];
        for (const cols of rows.slice(1)) {
            if (!cols[titleIndex]?.trim()) continue;
            if (cols.length !== headers.length) throw new Error(`Wrong column count near book ${result.length+1}.`);
            const get=name=>cols[index(name)] || '';
            const shelf=get('Exclusive Shelf').toLowerCase() || 'read';
            const finished=normalizeDate(get('Date Read'));
            result.push({title:cols[titleIndex],author:get('Author'),exclusiveShelf:shelf,owned:Number(get("Owned Copies"))>0,
                shelves:get('Bookshelves').split(',').map(s=>s.trim()).filter(s=>s && s.toLowerCase()!==shelf),
                pages:Number(get('Number of Pages'))||0,year:Number(get('Original Publication Year')||get('Year Published'))||null,
                rating:Number(get('My Rating'))||0,notes:get('My Review')||get('Private Notes'),
                importOrder:result.length+1,dateAdded:normalizeDate(get('Date Added'))||Date.now(),
                isbn:(get('ISBN13')||get('ISBN')).replace(/[^0-9X]/gi,'')||null,
                publisher:get('Publisher'),format:get('Binding'),additionalAuthors:get('Additional Authors').split(',').map(v=>v.trim()).filter(Boolean),
                reads:finished ? [{started:null,finished}] : shelf==='currently-reading' ? [{started:null,finished:null,currentPage:0}] : [],tags:[]});
        }
        if (!result.length) throw new Error('No books found. Your current list was kept.');
        applyImportedData({books:result, profile:{...profile,favourites:[]},goals,challenges,shelfColors}); alert(`CSV imported successfully: ${books.length} books.`);
    } catch(error) { alert('CSV import failed: '+error.message); }
}
function importJSON(text) {
    try {
        let data=JSON.parse(text.replace(/^\uFEFF/, ""));
        if(Array.isArray(data)) data={books:data};
        if (isRecord(data) && typeof data.reading_list_data === "string") {
            const storage=data;
            data={books:JSON.parse(storage.reading_list_data), profile:JSON.parse(storage.reading_list_profile||"{}"), goals:JSON.parse(storage.reading_goals_per_year||"{}"), shelfColors:JSON.parse(storage.reading_shelf_colors||"{}"), challenges:JSON.parse(storage.reading_challenges||"[]"), storage};
        }
        if (!isRecord(data) || !Array.isArray(data.books)) throw new Error('Missing book list.');
        normalizeBooks(data.books);
        if (!confirm('JSON import will replace current list and restore exported settings. Continue?')) return;
        applyImportedData(data); alert('JSON imported successfully!');
    } catch(error) { alert('JSON import failed: '+error.message); }
}
