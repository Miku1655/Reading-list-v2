function createBookCard(book) {
    const div = document.createElement("div");
    div.className = "book-card";
    div.dataset.bookId = book.importOrder;
    const emojis = book.emojis || [];
    const emojisDisplay = emojis.map(e => e.emoji).join(" ");
    const tooltip = emojis.map(e => `${e.emoji}${e.page ? ` (p.${e.page})` : ""}`).join(", ");
    const emojisHtml = emojis.length ? `<div style="margin-top:4px; font-size:1.4em;" title="${escapeHTML(tooltip)}">${escapeHTML(emojisDisplay)}</div>` : "";
    const readCount = getReadCount(book);
    const extraLayers = Math.min(Math.max(readCount - 1, 0), 5);
    if (extraLayers > 0) div.classList.add("stacked");
    for (let i = 0; i < extraLayers; i++) {
        const layer = document.createElement("div");
        layer.className = "stack-layer";
        div.appendChild(layer);
    }
    const coverHtml = book.coverUrl
        ? `<img src="${escapeHTML(book.coverUrl)}" alt="Cover" onerror="this.style.display='none'">`
        : `<div class="no-cover">No cover</div>`;
    div.innerHTML += `
        ${coverHtml}
        <strong class="profile-book-title">${escapeHTML(book.title || "No title")}</strong>
        <span class="profile-book-author">${escapeHTML(book.author || "")}</span>
        ${emojisHtml}
    `;
    div.title = `${book.title} — ${book.author}`;
    div.addEventListener("click", () => openEditModal(book));
    return div;
}

function createSeriesCard(series) {
    const progress = getSeriesProgress(series);
    if (!progress) return null;

    const { completed, total, percent } = progress;
    const isComplete = completed === total;

    let seriesBooks = readingBooks().filter(b => b.series === series);
    seriesBooks = seriesBooks.sort((a, b) => (a.seriesNumber ?? Infinity) - (b.seriesNumber ?? Infinity));

    const firstCoverBook = seriesBooks.find(b => b.coverUrl);
    const author = seriesBooks[0]?.author || "Various";
    const count  = seriesBooks.length;

    let coverHtml = `<div class="no-cover">Series</div>`;
    if (firstCoverBook) {
        coverHtml = `<img src="${escapeHTML(firstCoverBook.coverUrl)}" alt="Cover" onerror="this.style.display='none'">`;
    }

    const div = document.createElement("div");
    div.className = "book-card series-card";
    div.style.cursor = "pointer";

    const progressText = isComplete
        ? `<span class="series-progress-text series-progress-complete">${total} / ${total} completed ✓</span>`
        : `<span class="series-progress-text">${completed} / ${total} completed</span>`;

    const progressBar  = `<div class="series-progress-bar"><div class="series-progress-fill" style="width:${percent}%;"></div></div>`;
    const toggleIcon   = `<span class="series-toggle-icon">+</span>`;

    div.innerHTML = `
        ${coverHtml}
        <strong class="profile-book-title">${escapeHTML(series)}</strong>
        <span class="profile-book-author">${escapeHTML(author)}</span>
        <small>${count} book${count > 1 ? 's' : ''}</small>
        ${progressText}
        ${progressBar}
        ${toggleIcon}
    `;

    div.title = `${series} (${completed}/${total} completed) – click to ${total > 1 ? 'expand' : 'show'} details`;

    const detailsContainer = document.createElement("div");
    detailsContainer.className = "series-details collapsed";

    if (seriesBooks.length > 0) {
        const ul = document.createElement("ul");
        seriesBooks.forEach(book => {
            const status = book.exclusiveShelf === "read"              ? "✓ read"    :
                           book.exclusiveShelf === "currently-reading" ? "→ reading" :
                           book.exclusiveShelf === "dnf"               ? "✗ DNF"     : "to-read";

            let ratingHtml = "";
            if (book.rating > 0) {
                ratingHtml = `<span class="series-book-rating">${"★".repeat(book.rating)}${"☆".repeat(5 - book.rating)}</span>`;
            }

            const seriesNumHtml = book.seriesNumber != null
                ? `<span class="series-book-number">#${book.seriesNumber}</span>`
                : "";

            const titleHtml = `<strong class="series-book-title">${escapeHTML(book.title)}${seriesNumHtml ? ` (${escapeHTML(book.series)}, ${seriesNumHtml.replace(/<[^>]+>/g, '')})` : ''}</strong>`;

            const li = document.createElement("li");
            li.innerHTML = `
                ${book.coverUrl ? `<img src="${escapeHTML(book.coverUrl)}" class="series-book-thumb" alt="">` : '<div class="series-book-thumb-placeholder"></div>'}
                <span class="series-book-status">${status}</span>
                ${ratingHtml}
                ${seriesNumHtml}
                ${titleHtml}
            `;

            if (book.coverUrl) {
                const img = li.querySelector("img.series-book-thumb");
                img.onerror = () => {
                    img.style.display = "none";
                    const placeholder = document.createElement("div");
                    placeholder.className = "series-book-thumb-placeholder";
                    img.replaceWith(placeholder);
                };
            }

            ul.appendChild(li);
        });
        detailsContainer.appendChild(ul);
    } else {
        detailsContainer.innerHTML = "<p style='color:#888; font-style:italic; padding:8px;'>No books found in this series.</p>";
    }

    div.appendChild(detailsContainer);

    div.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        const isCollapsed = detailsContainer.classList.toggle("collapsed");
        const icon = div.querySelector(".series-toggle-icon");
        if (icon) icon.textContent = isCollapsed ? "+" : "−";
    });

    return div;
}

function makeFavouritesDraggable(container) {
    if (window.__sharedView || container.dataset.dragReady) return;
    const saveVisibleOrder=()=>{
        const visible=Array.from(container.querySelectorAll('.book-card'),card=>Number(card.dataset.bookId));
        const active=new Set(visible);
        let i=0;
        const next={...profile,favourites:profile.favourites.map(id=>active.has(id)?visible[i++]:id)};
        localStorage.setItem(PROFILE_KEY,JSON.stringify(next));
        profile=next;
    };
    container.dataset.dragReady = "true";
    container.addEventListener("dragstart", e => {
        const card = e.target.closest(".book-card");
        if (card) {
            draggedElement = card;
            card.classList.add("dragging");
            e.dataTransfer.effectAllowed = "move";
        }
    });
    container.addEventListener("dragover", e => {
        e.preventDefault();
        const card = e.target.closest(".book-card");
        if (card && card !== draggedElement) {
            const rect = card.getBoundingClientRect();
            const next = (e.clientY - rect.top) > (rect.height / 2);
            if (next && card.nextSibling !== draggedElement) {
                container.insertBefore(draggedElement, card.nextSibling);
            } else if (!next && card !== draggedElement.nextSibling) {
                container.insertBefore(draggedElement, card);
            }
        }
    });
    container.addEventListener("dragend", () => {
        if (draggedElement) {
            draggedElement.classList.remove("dragging");
            saveVisibleOrder();
            draggedElement = null;
        }
    });
    container.addEventListener("drop", e => e.preventDefault());
    container.addEventListener("touchstart", e => {
        if (e.touches.length === 1) {
            const card = e.target.closest(".book-card");
            if (card) { draggedElement = card; card.classList.add("dragging"); }
        }
    }, { passive: true });
    container.addEventListener("touchmove", e => {
        if (!draggedElement) return;
        e.preventDefault();
        const touch   = e.touches[0];
        const overElem = document.elementFromPoint(touch.clientX, touch.clientY);
        const card    = overElem ? overElem.closest(".book-card") : null;
        if (card && card !== draggedElement) {
            const rect = card.getBoundingClientRect();
            if (touch.clientY > rect.top + rect.height / 2) card.after(draggedElement);
            else card.before(draggedElement);
        }
    }, { passive: false });
    container.addEventListener("touchend", () => {
        if (draggedElement) {
            draggedElement.classList.remove("dragging");
            saveVisibleOrder();
            draggedElement = null;
        }
    });
}

// ── Autocomplete helpers ───────────────────────────────────────────────────────
// Collects unique non-empty values for a given book field across all books
function getUniqueFieldValues(field) {
    const set = new Set();
    books.forEach(b => {
        const val = b[field];
        if (val && typeof val === "string" && val.trim()) set.add(val.trim());
    });
    return [...set].sort((a, b) => a.localeCompare(b));
}

// Collects unique tags across all books
function getUniqueTags() {
    const set = new Set();
    books.forEach(b => {
        (b.tags || []).forEach(t => { if (t.trim()) set.add(t.trim()); });
    });
    return [...set].sort((a, b) => a.localeCompare(b));
}

// Populates a <datalist> element with the given options
function populateDatalist(datalistId, values) {
    const dl = document.getElementById(datalistId);
    if (!dl) return;
    dl.innerHTML = values.map(v => `<option value="${escapeHTML(v)}">`).join("");
}

// Refreshes all autocomplete datalists — called when opening the edit modal
function refreshAutocompleteLists() {
    populateDatalist("genreAutocomplete",    getUniqueFieldValues("genre"));
    populateDatalist("languageAutocomplete", getUniqueFieldValues("language"));
    populateDatalist("countryAutocomplete",  getUniqueFieldValues("country"));
    populateDatalist("seriesAutocomplete",   getUniqueFieldValues("series"));
    populateDatalist("authorAutocomplete",   getUniqueFieldValues("author"));
    populateDatalist("publisherAutocomplete",getUniqueFieldValues("publisher"));
    populateDatalist("formatAutocomplete",   getUniqueFieldValues("format"));
    // Tags autocomplete: user types comma-separated; we suggest after the last comma
    // This is handled by a custom input listener below.
}

// For the tags field we do inline completion: suggest after the last comma
function initTagsAutocomplete() {
    const tagsInput = document.getElementById("editTags");
    const tagsDl    = document.getElementById("tagsAutocomplete");
    if (!tagsInput || !tagsDl) return;

    tagsInput.addEventListener("input", () => {
        const raw    = tagsInput.value;
        const parts  = raw.split(",");
        const prefix = parts[parts.length - 1].trim().toLowerCase();

        if (!prefix) { tagsDl.innerHTML = ""; return; }

        const allTags  = getUniqueTags();
        const existing = parts.slice(0, -1).map(t => t.trim().toLowerCase());
        const filtered = allTags.filter(t =>
            t.toLowerCase().startsWith(prefix) &&
            !existing.includes(t.toLowerCase())
        );

        tagsDl.innerHTML = filtered.map(t => {
            // Value = everything before the last comma + the suggestion
            const before = parts.slice(0, -1).join(", ");
            const full   = before ? before + ", " + t : t;
            return `<option value="${escapeHTML(full)}">`;
        }).join("");
    });
}

// ── openEditModal ──────────────────────────────────────────────────────────────
let _modalEscHandler = null;
let originalFields, initialDraft, editingSource, editingProfile;
function editorState() {
    return JSON.stringify([editingBook, ...Array.from(document.querySelectorAll('#editModal input,#editModal select,#editModal textarea'),
        field=>field.type==='checkbox'?field.checked:field.value)]);
}
function requestCloseEditor() {
    if (!editingBook || initialDraft===editorState() || confirm('Discard changes?')) closeEditModal();
}
function openEditModal(book = null) {
    if (window.__sharedView || libraryInvalid) return;
    if (book) {book=books.find(b=>b.importOrder===book.importOrder);if(!book)return;}
    editingSource = book ? JSON.stringify(book) : null;
    editingProfile = localStorage.getItem(PROFILE_KEY);
    const owned = document.getElementById('listScope').value==='owned';
    editingBook = book ? normalizeBooks([book])[0] : {reads:[],quotes:[],tags:[],emojis:[],exclusiveShelf:owned?'owned-only':'to-read',owned,dateAdded:Date.now()};
    if (book) book = editingBook;
    document.getElementById('editorHeading').textContent = book ? 'Edit book' : 'Add book';
    document.getElementById('removeBook').hidden = !book;
    document.getElementById('editorError').textContent = '';
    document.getElementById('emojiPageInput').value = '';
    document.querySelectorAll('#editModal details').forEach(section=>section.open=section.id==='historyPanel');
    const ownedField=document.getElementById('editOwned');
    ownedField.checked = editingBook.owned===true;
    ownedField.disabled = editingBook.exclusiveShelf==='owned-only';
    // Refresh autocomplete lists before opening
    refreshAutocompleteLists();

    document.getElementById("editTitle").value         = book?.title        || "";
    document.getElementById("editAuthor").value        = book?.author       || "";
    document.getElementById("editSeries").value        = book?.series       || "";
    document.getElementById("editSeriesNumber").value  = book?.seriesNumber ?? "";
    document.getElementById("editLanguage").value      = book?.language     || "";
    document.getElementById("editCountry").value       = book?.country      || "";
    document.getElementById("editGenre").value         = book?.genre        || "";
    document.getElementById("editTags").value          = (book?.tags   || []).join(", ");
    document.getElementById("editShelves").value       = (book?.shelves|| []).join(", ");
    document.getElementById("editExclusiveShelf").value = editingBook.exclusiveShelf || "to-read";
    document.getElementById("editPages").value         = book?.pages  || "";
    document.getElementById("editYear").value          = book?.year   || "";
    document.getElementById("editRating").value        = book?.rating || 0;
    document.getElementById("editNotes").value         = book?.notes  || "";
    document.getElementById("editCoverUrl").value      = book?.coverUrl || "";
    document.getElementById("editIsbn").value          = book?.isbn    || "";
    document.getElementById("editFormat").value        = book?.format  || "";
    document.getElementById("editPublisher").value     = book?.publisher || "";
    document.getElementById("editAdditionalAuthors").value = (book?.additionalAuthors || []).join(", ");

    const _altTitles = book?.altTitles || {};
    document.getElementById("editAltTitlePl").value = _altTitles.pl || "";
    document.getElementById("editAltTitleEn").value = _altTitles.en || "";
    document.getElementById("editAltTitleJa").value = _altTitles.ja || "";

    const _updateAltVisibility = () => {
        const lc = getBookLangCode({ language: document.getElementById("editLanguage").value });
        document.getElementById("altTitlePl").style.display = lc === "pl" ? "none" : "";
        document.getElementById("altTitleEn").style.display = lc === "en" ? "none" : "";
        document.getElementById("altTitleJa").style.display = lc === "ja" ? "none" : "";
    };
    _updateAltVisibility();
    const langInput = document.getElementById("editLanguage");
    langInput.oninput = _updateAltVisibility;

    document.getElementById("editDateAdded").value = book?.dateAdded
        ? localDateInput(book.dateAdded)
        : "";

    const preview = document.getElementById("coverPreview");
    if (book?.coverUrl) {
        preview.src = book.coverUrl;
        preview.style.display = "block";
    } else {
        preview.style.display = "none";
    }

    document.getElementById("editFavourite").checked = !!book && profile.favourites.includes(book.importOrder);

    const updateSeries = () => {
        const name = document.getElementById('editSeries').value.trim();
        document.getElementById('favSeriesLabel').style.display = name ? 'flex' : 'none';
        document.getElementById('editFavouriteSeries').checked = profile.favouriteSeries.includes(name);
    };
    document.getElementById('editSeries').oninput = updateSeries;
    updateSeries();

    // ── Reads list ─────────────────────────────────────────────────────────────
    const readsList = document.getElementById("readsList");
    readsList.innerHTML = "";

    function rebuildReadsList() {
        readsList.innerHTML = "";
        editingBook.reads.forEach((read, idx) => {
            const div = document.createElement("div");
            div.className = "read-entry";
            div.innerHTML = `
                <label>Started<input type="date" class="readStart" value="${localDateInput(read.started)}"></label>
                <label>Finished<input type="date" class="readFinish" value="${localDateInput(read.finished)}"></label>
                <label class="progress-entry">Page<input type="number" class="readCurrentPage" min="0" value="${read.currentPage || 0}"></label>
                <button type="button" class="removeRead">Remove</button>`;
            div.querySelector('.removeRead').onclick = () => { editingBook.reads.splice(idx,1); rebuildReadsList(); };
            const page = div.querySelector('.progress-entry');
            page.style.display = read.finished == null ? '' : 'none';
            div.querySelector('.readStart').oninput = e => { read.started = normalizeDate(e.target.value); };
            div.querySelector('.readFinish').oninput = e => {
                read.finished = normalizeDate(e.target.value);
                page.style.display = read.finished == null ? '' : 'none';
            };
            div.querySelector('.readCurrentPage').oninput = e => { read.currentPage = Number(e.target.value)||0; };
            readsList.appendChild(div);
        });
    }
    rebuildReadsList();
    const status = document.getElementById('editExclusiveShelf');
    document.getElementById('addReadBtn').onclick = () => {
        editingBook.reads.push({ started:null,finished:null,currentPage:0 });
        rebuildReadsList();
        readsList.lastElementChild.querySelector('.readStart').focus();
    };
    let autoStart = null;
    status.onchange = () => {
        editingBook.exclusiveShelf = status.value;
        ownedField.disabled = status.value === 'owned-only';
        if (ownedField.disabled) ownedField.checked = true;
        if (status.value === 'currently-reading') {
            document.getElementById('historyPanel').open=true;
            if (!editingBook.reads.some(read => read.finished == null)) {
                autoStart = {started:normalizeDate(localDateInput(Date.now())),finished:null,currentPage:0};
                editingBook.reads.push(autoStart);
            }
        } else if (autoStart && !autoStart.finished && !autoStart.currentPage && autoStart.started===normalizeDate(localDateInput(Date.now()))) {
            editingBook.reads = editingBook.reads.filter(r=>r!==autoStart);
            autoStart = null;
        }
        rebuildReadsList();
    };

    // ── Emojis ─────────────────────────────────────────────────────────────────
    editingBook.emojis = editingBook.emojis || [];
    if (window.__updateEmojiDisplay) window.__updateEmojiDisplay();

    // ── Quotes list ────────────────────────────────────────────────────────────
    const quotesList = document.getElementById("quotesList");
    quotesList.innerHTML = "";
    editingBook.quotes = editingBook.quotes || [];

    function rebuildQuotesList() {
        quotesList.innerHTML = "";
        editingBook.quotes.forEach((quote, idx) => {
            const div = document.createElement("div");
            div.className = "quote-entry";
            div.innerHTML = `
                <textarea class="quoteText" placeholder="Quote text">${escapeHTML(quote.text || "")}</textarea>
                <input type="number" class="quotePage" placeholder="Page" value="${quote.page ?? ''}">
                <input type="date" class="quoteDate" value="${quote.date ? localDateInput(quote.date) : ''}">
                <label class="check"><input type="checkbox" class="quoteFavorite" ${quote.favorite ? 'checked' : ''}> Favourite</label>
                <button type="button" class="removeQuote">Remove</button>
            `;
            div.querySelector(".removeQuote").onclick     = () => { editingBook.quotes.splice(idx, 1); rebuildQuotesList(); };
            div.querySelector(".quoteText").oninput       = e => { quote.text     = e.target.value.trim(); };
            div.querySelector(".quotePage").oninput       = e => { quote.page     = e.target.value ? Number(e.target.value) : null; };
            div.querySelector(".quoteDate").oninput       = e => { quote.date     = e.target.value ? normalizeDate(e.target.value) : null; };
            div.querySelector(".quoteFavorite").onchange  = e => { quote.favorite = e.target.checked; };
            quotesList.appendChild(div);
        });
    }

    rebuildQuotesList();

    document.getElementById("addQuoteBtn").onclick = () => {
        editingBook.quotes.push({ text: "", page: null, date: null, favorite: false });
        rebuildQuotesList();
    };

    // ── Keyboard shortcuts for the modal ──────────────────────────────────────
    // Ctrl+S / Cmd+S → save; Escape → close
    if (_modalEscHandler) {
        document.removeEventListener("keydown", _modalEscHandler);
    }
    _modalEscHandler = (e) => {
        // Only act when the edit modal is open
        const modal = document.getElementById("editModal");
        if (!modal || modal.style.display === "none") return;

        if (e.key === "Escape") {
            requestCloseEditor();
            return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key === "s") {
            e.preventDefault();
            document.getElementById("saveEdit").click();
        }
    };
    document.addEventListener("keydown", _modalEscHandler);

    document.getElementById("editModal").style.display = "flex";
    document.querySelector('.editor-scroll').scrollTop=0;
    originalFields=Object.fromEntries(Array.from(document.querySelectorAll('#editModal [id^="edit"]'),el=>[el.id,el.type==='checkbox'?el.checked:el.value]));
    initialDraft=editorState();
    if (!book) document.getElementById('editTitle').focus();

}

function closeEditModal() {
    if (_modalEscHandler) {
        document.removeEventListener("keydown", _modalEscHandler);
        _modalEscHandler = null;
    }
    editingBook = null;
    document.getElementById("editModal").style.display = "none";
}

// ── Emoji picker (single initialisation) ──────────────────────────────────────
(() => {
    const currentEmojisSpan = document.getElementById("currentEmojis");
    const pageInput         = document.getElementById("emojiPageInput");
    const picker            = document.getElementById("emojiPicker");
    if (!currentEmojisSpan || !pageInput || !picker) return;

    const emojiPickerText = "🙂 😐 😞 😭 💢 😂 😢 😡 🤔 🔥 ❄️ 🧠 🖤 ✨ ❤️ 🎯 🌫️ ☕️";
    const emojiList = emojiPickerText.trim().split(/\s+/).filter(e => e.length);

    function updateEmojiDisplay() {
        if (!editingBook || !Array.isArray(editingBook.emojis) || editingBook.emojis.length === 0) {
            currentEmojisSpan.innerHTML = "None";
            return;
        }
        currentEmojisSpan.innerHTML = editingBook.emojis.map((e, i) =>
            `<span style="margin:0 6px; cursor:pointer; border-radius:4px; padding:2px 6px; background:transparent; display:inline-block; user-select:none;" data-index="${i}" title="Click to remove">
                ${escapeHTML(e.emoji)} ${e.page ? `<small>(p.${e.page})</small>` : ''}
            </span>`
        ).join("");
    }

    window.__updateEmojiDisplay = updateEmojiDisplay;

    currentEmojisSpan.onclick = (ev) => {
        const span = ev.target.closest("span[data-index]");
        if (!span || !editingBook) return;
        const i = Number(span.dataset.index);
        if (!Number.isFinite(i)) return;
        editingBook.emojis.splice(i, 1);
        pageInput.value = "";
        updateEmojiDisplay();
    };

    picker.innerHTML = emojiList.map(e => `<span style="margin:0 6px; cursor:pointer;">${e}</span>`).join("");
    picker.onclick   = (ev) => {
        const span = ev.target.closest("span");
        if (!span || !editingBook) return;
        const emoji = span.textContent.trim();
        if (!emojiList.includes(emoji)) return;
        const pageVal = pageInput.value.trim();
        const page    = pageVal ? Number(pageVal) : null;
        editingBook.emojis = editingBook.emojis || [];
        editingBook.emojis.push({ emoji, page });
        pageInput.value = "";
        updateEmojiDisplay();
    };

    // Initialise tags autocomplete once
    initTagsAutocomplete();
})();

// ── saveEdit ───────────────────────────────────────────────────────────────────
document.getElementById("saveEdit").addEventListener("click", () => {
    if (!editingBook) return;
    const invalid = [...document.querySelectorAll('#editModal input')].find(field=>!field.validity.valid);
    if(invalid) {
        const section = invalid.closest('details');
        if(section) section.open = true;
        invalid.reportValidity(); return;
    }
    const now   = Date.now();
    const daStr = document.getElementById("editDateAdded").value;
    const dateAdded = !daStr || daStr === localDateInput(editingBook.dateAdded) ? editingBook.dateAdded ?? now : normalizeDate(daStr);

    if (!document.getElementById("editTitle").value.trim()) return alert("Please enter a book title.");
    if (editingBook.reads.some(r => r.started && r.finished && localDateInput(r.finished) < localDateInput(r.started) && !JSON.parse(editingSource || "{}").reads?.some(old=>old.started===r.started && old.finished===r.finished))) return alert("A finish date cannot precede its start date.");

    const data = {
        title:             document.getElementById("editTitle").value.trim(),
        author:            document.getElementById("editAuthor").value.trim(),
        series:            document.getElementById("editSeries").value.trim(),
        seriesNumber:      document.getElementById("editSeriesNumber").value ? Number(document.getElementById("editSeriesNumber").value) : null,
        language:          document.getElementById("editLanguage").value.trim() || null,
        country:           document.getElementById("editCountry").value.trim()  || null,
        genre:             document.getElementById("editGenre").value.trim()    || null,
        isbn:              document.getElementById("editIsbn").value.trim()     || null,
        format:            document.getElementById("editFormat").value.trim()   || null,
        publisher:         document.getElementById("editPublisher").value.trim()|| null,
        additionalAuthors: document.getElementById("editAdditionalAuthors").value.split(",").map(s => s.trim()).filter(Boolean),
        owned: document.getElementById("editOwned").checked,
        altTitles: {
            ...editingBook.altTitles,
            pl: document.getElementById("editAltTitlePl").value.trim() || null,
            en: document.getElementById("editAltTitleEn").value.trim() || null,
            ja: document.getElementById("editAltTitleJa").value.trim() || null,
        },
        tags:           document.getElementById("editTags").value.split(",").map(t => t.trim()).filter(Boolean),
        shelves:        document.getElementById("editShelves").value.split(",").map(s => s.trim()).filter(Boolean),
        exclusiveShelf: document.getElementById("editExclusiveShelf").value,
        pages:          Number(document.getElementById("editPages").value) || 0,
        year:           Number(document.getElementById("editYear").value)  || null,
        rating:         Number(document.getElementById("editRating").value) || 0,
        notes:          document.getElementById("editNotes").value.trim(),
        coverUrl:       document.getElementById("editCoverUrl").value.trim() || null,
        reads:          editingBook.reads.map(r => ({ ...r, currentPage: Math.max(0, Number(r.currentPage) || 0) })),
        emojis:         editingBook.emojis || [],
        quotes:         editingBook.quotes
            .map(q => ({ ...q, text: q.text }))
            .filter(q => q.text.length > 0),
        dateAdded
    };

    if (data.coverUrl && !/^(https?:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/i.test(data.coverUrl)) return alert('Invalid cover URL.');
    const bookId = editingBook.importOrder ?? nextImportOrder;
    const existing = books.find(b=>b.importOrder===bookId);
    if (editingSource !== (existing ? JSON.stringify(existing) : null)) return alert('Book changed. Reopen it.');
    if (existing) {
        for (const key of Object.keys(data)) {
            const id = 'edit'+key[0].toUpperCase()+key.slice(1);
            const field = document.getElementById(id);
            if (field && originalFields[id]===(field.type==='checkbox'?field.checked:field.value)) delete data[key];
        }
        for(const lang of ['Pl','En','Ja']) {
            const id='editAltTitle'+lang;
            if (originalFields[id]===document.getElementById(id).value && !(lang.toLowerCase() in editingBook.altTitles)) delete data.altTitles[lang.toLowerCase()];
        }
    }
    const draft = {...editingBook,...data,importOrder:bookId};
    const updated = existing ? books.map(b=>b===existing ? draft : b) : [draft,...books];
    const nextProfile = normalizeProfile(profile);
    const setFavourite = (key,id,active) => {
        const values = new Set(nextProfile[key]);
        if (active) values.add(id); else values.delete(id);
        nextProfile[key] = [...values];
    };
    setFavourite('favourites',bookId,document.getElementById('editFavourite').checked);
    if(draft.series) setFavourite('favouriteSeries',draft.series,document.getElementById('editFavouriteSeries').checked);
    commitEditor(normalizeBooks(updated),nextProfile);
});
function commitEditor(updated, nextProfile) {
    try {
        if (editingProfile !== localStorage.getItem(PROFILE_KEY)) throw Error('Profile changed. Reopen editor.');
        commitLibrary(updated,{[PROFILE_KEY]:JSON.stringify(nextProfile)});
    } catch (error) {
        document.getElementById('editorError').textContent=error.message;
        return;
    }
    profile=nextProfile;
    closeEditModal();
    renderAll();
}
document.getElementById('cancelEdit').onclick = requestCloseEditor;
document.getElementById('removeBook').onclick = () => {
    const id=editingBook?.importOrder;
    if (!id || !confirm('Delete this book?')) return;
    const nextProfile=normalizeProfile(profile);
    nextProfile.favourites=nextProfile.favourites.filter(value=>value!==id);
    commitEditor(books.filter(b=>b.importOrder!==id),nextProfile);
};
