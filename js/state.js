// Element references needed early (for loadLocalData)
const minAuthorBooksInput = document.getElementById("minAuthorBooks");
const showCoversTimelineCheckbox = document.getElementById("showCoversTimeline");
const showYearGoalProgressCheckbox = document.getElementById("showYearGoalProgress");
const profileNickInput = document.getElementById("profileNick");
const profileBioTextarea = document.getElementById("profileBio");
const profilePicImg = document.getElementById("profilePic");
const coversCountP = document.getElementById("coversCount");
const goalYearInput = document.getElementById("goalYear");
const yearBooksGoalInput = document.getElementById("yearBooksGoal");
const yearPagesGoalInput = document.getElementById("yearPagesGoal");

const defaultAvatar=profilePicImg.src;
// Global state
let currentUser = null;
let userRef = null;
let editingBook = null;
let books = [];
let nextImportOrder = 1;
let sortState = { column: null, direction: -1 };
let shelfColors = {};
let goals = {};
let profile = { favourites: [], favouriteSeries: [] };
let draggedElement = null;
let minAuthorBooks = 2;
let showCoversInTimeline = false;
let challenges = [];
let showYearGoalProgress = true;
let hideToReadExceptOwnShelf = false;
let notePopup = null;
let settings = {};
let profileSearchable = true;

function loadLocalData() {
    readLibrary();
    challenges = normalizeChallenges(readStoredJSON(CHALLENGES_KEY, []));
    profile = normalizeProfile(readStoredJSON(PROFILE_KEY, {}));
    goals       = readStoredJSON(GOALS_KEY, {});
    goals = normalizeGoals(goals);
    shelfColors = readStoredJSON(SHELF_COLORS_KEY, {});
    shelfColors = normalizeShelfColors(shelfColors);

    // ── Settings ──
    document.getElementById("showNumbers").checked = readStoredJSON(SHOW_NUM_KEY, true);
    minAuthorBooks = Number(localStorage.getItem(MIN_AUTHOR_BOOKS_KEY)) || 2;
    minAuthorBooksInput.value = minAuthorBooks;
    showCoversInTimeline = readStoredJSON(SHOW_COVERS_TIMELINE_KEY, false);
    showCoversTimelineCheckbox.checked = showCoversInTimeline;
    showYearGoalProgress = readStoredJSON(SHOW_YEAR_GOAL_PROGRESS_KEY, true);
    showYearGoalProgressCheckbox.checked = showYearGoalProgress;
    hideToReadExceptOwnShelf = readStoredJSON(HIDE_TO_READ_KEY, false);
    document.getElementById("hideToReadExceptOwn").checked = hideToReadExceptOwnShelf;
    loadTitleLangPref();

    // ── Profile searchable ──
    profileSearchable = readStoredJSON(PROFILE_SEARCHABLE_KEY, true);
    const searchableCheckbox = document.getElementById("profileSearchable");
    if (searchableCheckbox) searchableCheckbox.checked = profileSearchable;

    // Constellation / generic settings
    settings = readStoredJSON('settings', {});
    if (!isRecord(settings)) settings={};
    const c=isRecord(settings.constellation)?settings.constellation:{};
    settings.constellation={showSeriesLines:true,showAuthorLines:true,showFavoritesGlow:true,...c,
        mode:c.mode==='rating'?'rating-pages':c.mode==='constellation'?'random':['timeline','rating-pages','random'].includes(c.mode)?c.mode:'timeline'};
    cachedPositions={};
    const controls={mode:'constellationMode',showSeriesLines:'showSeriesLines',showAuthorLines:'showAuthorLines',showFavoritesGlow:'showFavoritesGlow'};
    for(const [key,id] of Object.entries(controls)){
        const control=document.getElementById(id);
        if(key==='mode')control.value=settings.constellation[key];
        else control.checked=settings.constellation[key];
    }
    // ── Profile UI ──
    profileNickInput.value  = profile.nick    || "";
    profileBioTextarea.value = profile.bio   || "";
    profilePicImg.src=profile.picture || defaultAvatar;

    loadGoalsForYear();
    updateCoversCount();
    if(typeof loadUiPreferences==='function')loadUiPreferences();
}

function loadGoalsForYear() {
    const year = Number(goalYearInput.value) || new Date().getFullYear();
    goalYearInput.value = year;
    const g = goals[year] || {};
    yearBooksGoalInput.value = g.books || "";
    yearPagesGoalInput.value = g.pages || "";
}

function saveChallengesToLocal() {
    localStorage.setItem(CHALLENGES_KEY, JSON.stringify(challenges));
}

function saveSettingsToLocal() {
    localStorage.setItem('settings', JSON.stringify(settings));
}
