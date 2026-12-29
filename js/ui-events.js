// Core tab/button events
document.querySelectorAll(".tab").forEach(btn => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
document.getElementById("addBook").addEventListener("click", () => openEditModal());

// ── Search: debounced so every keystroke doesn't trigger a full re-render ──────
document.getElementById("searchInput").addEventListener("input", renderTableDebounced);

document.getElementById("shelfFilter").addEventListener("change", renderTable);
document.getElementById("refreshWaitingBtn").addEventListener("click", renderWaitingWidget);
document.getElementById("refreshRediscoverBtn").addEventListener("click", renderRediscoverWidget);
document.getElementById("refreshQuoteBtn")?.addEventListener("click", renderQuoteOfTheDay);
document.querySelectorAll("th[data-col]").forEach(th => th.addEventListener("click", () => {
    if (sortState.column === th.dataset.col) {
        sortState.direction *= -1;
    } else {
        sortState.column = th.dataset.col;
        sortState.direction = 1;
    }
    updateSortIndicators();
    renderTable();
}));
document.getElementById("sortRecent").addEventListener("click", () => {
    if (sortState.column === null) {
        sortState.direction *= -1;
    } else {
        sortState.column = null;
        sortState.direction = -1;
    }
    updateSortIndicators();
    renderTable();
});

document.getElementById('listScope').addEventListener('change', () => {
    document.getElementById('shelfFilter').value = 'all';
    document.getElementById('searchInput').value = '';
    populateShelfFilter();
    renderTable();renderYearGoalProgress();
});
document.getElementById('closeEdit').addEventListener('click', requestCloseEditor);
document.getElementById('editModal').addEventListener('click', e => {
    if (e.target === e.currentTarget) requestCloseEditor();
});

// Unified library, cover and preferences sync.
document.getElementById('saveCloudBtn').addEventListener('click',()=>syncCloud('save'));
document.getElementById('loadCloudBtn').addEventListener('click',()=>syncCloud('load'));

// Share buttons
document.getElementById("generateShareBtn")?.addEventListener("click", generateShareLink);
document.getElementById("revokeShareBtn")?.addEventListener("click", revokeShareLink);

// Covers management — batch fetch: collect all results then render once
document.getElementById("fetchAllCovers").addEventListener("click", async () => {
    const missing = books.filter(b => !b.coverUrl && b.title);
    if (missing.length === 0) return alert("No books are missing covers.");
    if (!confirm(`Auto-fetch covers for ${missing.length} book(s)? This may take a while.`)) return;
    let found = 0;
    for (const b of missing) {
        const url = await fetchCover(b);
        if (url && books.includes(b) && !b.coverUrl) {
            b.coverUrl = url;
            found++;
            // Save to local after each find, but don't re-render yet
            saveBooksToLocal();
        }
        await new Promise(r => setTimeout(r, 800)); // rate limit
    }
    // Single render after all fetches complete
    renderAll();
    alert(`Done! Found covers for ${found} book(s).`);
});
document.getElementById("clearLocalCovers").addEventListener("click", async () => {
    if (!confirm("Remove ALL cover URLs from local data? This is irreversible locally.")) return;
    try { await LibraryBackups.before('Before removing covers'); }
    catch { return alert('Backup failed.'); }
    books.forEach(b => b.coverUrl = null);
    saveBooksToLocal();
    renderAll();
    alert("All local covers cleared.");
});

// Import/Export/Clear
document.getElementById("fileInput").addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async ev => {
        const text = ev.target.result;
        try { await LibraryBackups.before('Before import'); }
        catch { alert('Backup failed. Import stopped.'); return; }
        if (file.name.toLowerCase().endsWith(".json")) {
            importJSON(text);
        } else if (file.name.toLowerCase().endsWith(".csv")) {
            if (confirm("Import CSV (Goodreads format)? This will replace your current list.")) {
                parseCSV(text);
            }
        } else {
            alert("Please select a .json or .csv file");
        }
    };
    reader.onerror = () => alert("Could not read the selected file.");
    reader.readAsText(file);
    e.target.value = "";
});
document.getElementById("exportData").addEventListener("click", () => {
    const data = createFullExport();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    saveDownload(blob, "reading-list-export.json");
});

// CSV export button — wired directly (no optional chaining; element is guaranteed by index.html)
document.getElementById("exportCSV").addEventListener("click", exportCSV);

document.getElementById("clearStorage").addEventListener("click", async () => {
    if (confirm("Clear local library and settings?")) {
        try { await LibraryBackups.before("Before clear"); } catch { alert("Backup failed."); return; }
        for (const key of Object.keys(appStorageSnapshot())) localStorage.removeItem(key);
        clearDuelView(); loadBattleData();
        books = [];
        profile = { favourites: [], favouriteSeries: [] };
        goals = {};
        shelfColors = {};
        loadLocalData();
        renderAll();
    }
});

// Goals
document.getElementById("goalYear").addEventListener("change", () => {
    loadGoalsForYear();
    renderChallengesTab();
});
document.getElementById("saveGoal").addEventListener("click", () => {
    const year = Number(document.getElementById("goalYear").value) || new Date().getFullYear();
    const booksG = Number(document.getElementById("yearBooksGoal").value) || 0;
    const pages = Number(document.getElementById("yearPagesGoal").value) || 0;
    if (booksG || pages) {
        goals[year] = { ...goals[year], books: booksG, pages };
    } else {
        delete goals[year];
    }
    localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
    renderChallengesTab();
    renderYearGoalProgress();
});
document.getElementById("removeGoal").addEventListener("click", () => {
    const year = Number(document.getElementById("goalYear").value);
    if (goals[year] && confirm(`Remove goals for ${year}?`)) {
        delete goals[year];
        localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
        loadGoalsForYear();
        renderChallengesTab();
        renderYearGoalProgress();
    }
});

// Settings
document.getElementById("showNumbers").addEventListener("change", e => {
    const value = e.target.checked;
    localStorage.setItem(SHOW_NUM_KEY, JSON.stringify(value));
    renderTable();
});
document.getElementById("showYearGoalProgress").addEventListener("change", e => {
    showYearGoalProgress = e.target.checked;
    localStorage.setItem(SHOW_YEAR_GOAL_PROGRESS_KEY, JSON.stringify(showYearGoalProgress));
    renderYearGoalProgress();
});
document.getElementById("minAuthorBooks").addEventListener("change", () => {
    minAuthorBooks = Math.max(1, Number(document.getElementById("minAuthorBooks").value) || 2);
    localStorage.setItem(MIN_AUTHOR_BOOKS_KEY, minAuthorBooks);
    renderStats();
});
document.getElementById("showCoversTimeline").addEventListener("change", e => {
    showCoversInTimeline = e.target.checked;
    localStorage.setItem(SHOW_COVERS_TIMELINE_KEY, JSON.stringify(showCoversInTimeline));
    renderTimeline();
});
document.getElementById("hideToReadExceptOwn").addEventListener("change", e => {
    hideToReadExceptOwnShelf = e.target.checked;
    localStorage.setItem(HIDE_TO_READ_KEY, JSON.stringify(hideToReadExceptOwnShelf));
    renderTable();
});
document.getElementById("titleLangPref")?.addEventListener("change", e => {
    saveTitleLangPref(e.target.value);
});

// ── Profile searchable toggle ─────────────────────────────────────────────────
document.getElementById("profileSearchable")?.addEventListener("change", async e => {
    profileSearchable = e.target.checked;
    localStorage.setItem(PROFILE_SEARCHABLE_KEY, JSON.stringify(profileSearchable));
    await publishProfile?.();
});

// ── Profile search tab — search button + Enter key ────────────────────────────
document.getElementById("profileSearchBtn")?.addEventListener("click", async () => {
    const query = document.getElementById("profileSearchInput")?.value || "";
    const resultsEl = document.getElementById("profileSearchResults");

    if (query.trim().length < 2) {
        renderSearchResults(null, query);
        return;
    }

    if (resultsEl) {
        resultsEl.innerHTML = `<p style="color:#888; text-align:center; padding:16px;">Searching…</p>`;
    }

    try {
        const results = await searchProfiles(query);
        renderSearchResults(results, query);
    } catch (err) {
        if (resultsEl) {
            resultsEl.innerHTML = `<p style="color:#c66; text-align:center; padding:16px;">
                Search failed: ${escapeHTML(err.message)}
            </p>`;
        }
    }
});

document.getElementById("profileSearchInput")?.addEventListener("keydown", e => {
    if (e.key === "Enter") document.getElementById("profileSearchBtn")?.click();
});

// Profile
document.getElementById("profilePic").addEventListener("click", () => document.getElementById("profilePicInput").click());
document.getElementById("profilePicInput").addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    const source=profile;
    reader.onload = ev => {
        if(source!==profile || window.__sharedView)return;
        const next={...profile,picture:ev.target.result};
        try {localStorage.setItem(PROFILE_KEY,JSON.stringify(next));}
        catch {return alert('Image too large.');}
        profile=next;profilePicImg.src=next.picture;
    };
    reader.readAsDataURL(file);
});

let profileSaveTimeout;
function saveProfileText() {
    const changed = {...profile, nick:profileNickInput.value.trim(), bio:profileBioTextarea.value.trim()};
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(changed)); }
    catch { alert('Profile save failed.'); return; }
    profile = changed;
    clearTimeout(profileSaveTimeout);
    profileSaveTimeout = setTimeout(()=>publishProfile().catch(()=>setCloudFeedback('Profile sync failed.',true)),800);
}
profileNickInput.addEventListener('input',saveProfileText);
profileBioTextarea.addEventListener('input',saveProfileText);

// Modal fetch cover
document.getElementById("fetchCoverBtn").addEventListener("click", async () => {
    const title = document.getElementById("editTitle").value.trim();
    if (!title) return alert("Enter a title first.");
    const tempBook = {
        title: title,
        author: document.getElementById("editAuthor").value.trim()
    };
    const draft = editingBook, field = document.getElementById('editCoverUrl'), old = field.value;
    const url = await fetchCover(tempBook);
    if (!draft || draft !== editingBook || field.value !== old || tempBook.author!==document.getElementById('editAuthor').value.trim() || title !== document.getElementById('editTitle').value.trim()) return;
    const preview = document.getElementById("coverPreview");
    if (url) {
        document.getElementById("editCoverUrl").value = url;
        preview.src = url;
        preview.style.display = "block";
    } else {
        alert("No cover found for this book.");
    }
});

// Search info
document.getElementById("filterInfo").addEventListener("click", () => {
    alert(`Search syntax:
- Normal words → title / author / series / notes
- rated=4, rated>3, rated<=2, rated=0 (unrated)
- pages=500, pages>300, pages<=100
- year=2020, year>=-50, year<0 (negative = BC)
- cover=true / cover=false
- read=2026, read>2020, read<=2024
- lang:english, lang:jap, lang:none
- country:japan, country:none
- genre:fantasy, genre:none
- tag:mood, tag:none
- added:2024, added>2023-06-01, added:none
Combine terms with spaces (AND).`);
});

// Auth buttons
document.getElementById("signInBtn").addEventListener("click", () => {
    const email = document.getElementById("authEmail").value.trim();
    const pass = document.getElementById("authPassword").value;
    if (!email || !pass) return alert("Enter email and password");
    auth.signInWithEmailAndPassword(email, pass).catch(err => alert("Sign in error: " + err.message));
});
document.getElementById("signUpBtn").addEventListener("click", () => {
    const email = document.getElementById("authEmail").value.trim();
    const pass = document.getElementById("authPassword").value;
    if (!email || !pass) return alert("Enter email and password");
    auth.createUserWithEmailAndPassword(email, pass).catch(err => alert("Sign up error: " + err.message));
});
document.getElementById("signOutBtn").addEventListener("click", () => auth.signOut());

// ── Year in Review modal: Escape to close ─────────────────────────────────────
document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
        const modal = document.getElementById("yearReviewModal");
        if (modal && modal.style.display !== "none") {
            modal.classList.remove("modal-visible");
            setTimeout(() => {
                modal.style.display = "none";
                if (typeof tempCoverDataUrls !== "undefined") tempCoverDataUrls = {};
            }, 300);
        }
    }
});

// Initial load
document.addEventListener("DOMContentLoaded", async () => {
    const params  = new URLSearchParams(location.search);
    const shareId = params.get("view");

    if (shareId) {
        // Shared view — load public Firebase data, skip normal local flow
        window.__sharedView = true;
        if(!await loadSharedView(shareId)){
            window.__sharedView=false;
            initApp();
        }
    } else {
        // Normal view
        initApp();
        document.getElementById("goalYear").value = new Date().getFullYear();
        loadGoalsForYear();
        if (localStorage.getItem(TAB_KEY) === "constellation") {
            setTimeout(initConstellation, 100);
        }
        // Restore share link UI if one was previously generated
        const savedShareId = localStorage.getItem(SHARE_KEY);
        if (savedShareId) {
            const url = shareLinkUrl(savedShareId);
            updateShareUI(url);
        }
    }
});

document.getElementById("addChallenge")?.addEventListener("click", addChallenge);


document.getElementById("saveBattleLimit")?.addEventListener("click", () => {
    const val = document.getElementById("battleRankingLimitInput").value;
    saveBattleRankingLimit(val);
    alert("Ranking limit saved!");
});
document.getElementById("resetBattleData")?.addEventListener("click", () => {
    resetBattleStats();
});
document.getElementById("resetBattleBlacklist")?.addEventListener("click", () => {
    resetBlacklist();
});
