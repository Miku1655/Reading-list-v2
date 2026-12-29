const UI_PREFS_KEY='reading_ui_preferences';
const LIST_COLUMNS=['rating','author','cover','shelves','pages','year','lastRead','reads'];
const DEFAULT_UI_PREFERENCES={theme:'dark',accent:'#c5a86a',textSize:16,font:'system',density:'comfortable',coverHeight:80,
    reducedMotion:false,startupTab:'remember',defaultSort:'recent',sortDirection:'desc',hiddenColumns:[],duelStarGuide:false};
let uiPreferences={...DEFAULT_UI_PREFERENCES},startingSortApplied=false;
function normalizeUiPreferences(input) {
    const value=isRecord(input)?input:{},result={...DEFAULT_UI_PREFERENCES,...value};
    for(const [key,values] of Object.entries({theme:['dark','light','sepia','system'],font:['system','serif','mono'],density:['comfortable','compact','spacious'],defaultSort:['recent','title','author','rating','pages'],sortDirection:['asc','desc'],startupTab:['remember','list','profile','search','stats','timeline','challenges','world-map','constellation','quiz','quotes','battle','options']}))if(!values.includes(result[key]))result[key]=DEFAULT_UI_PREFERENCES[key];
    if(!/^#[0-9a-f]{6}$/i.test(result.accent))result.accent=DEFAULT_UI_PREFERENCES.accent;
    result.textSize=Math.max(14,Math.min(22,Number(result.textSize)||16));
    result.coverHeight=Math.max(32,Math.min(120,Number(result.coverHeight)||80));
    result.hiddenColumns=Array.isArray(result.hiddenColumns)?result.hiddenColumns.filter(v=>LIST_COLUMNS.includes(v)):[];
    for(const key of ['reducedMotion','duelStarGuide'])result[key]=typeof result[key]==='boolean'?result[key]:DEFAULT_UI_PREFERENCES[key];
    delete result.duelIncludeReading;
    return result;
}
function loadUiPreferences() {uiPreferences=normalizeUiPreferences(readStoredJSON(UI_PREFS_KEY,{}));applyUiPreferences();refreshOptions();}
function saveUiPreferences() {uiPreferences=normalizeUiPreferences(uiPreferences);localStorage.setItem(UI_PREFS_KEY,JSON.stringify(uiPreferences));applyUiPreferences();refreshOptions();}
function applyUiPreferences() {
    const p=uiPreferences,root=document.documentElement;
    root.dataset.theme=p.theme==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):p.theme;
    root.style.setProperty('--accent',p.accent);root.style.setProperty('--text-size',p.textSize+'px');
    root.style.setProperty('--list-cover-height',p.coverHeight+'px');
    root.dataset.font=p.font;root.dataset.density=p.density;
    document.body.classList.toggle('reduce-motion',p.reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches);
    LIST_COLUMNS.forEach(column=>document.body.classList.toggle('hide-list-'+column,p.hiddenColumns.includes(column)));
    if(!startingSortApplied){sortState={column:p.defaultSort==='recent'?null:p.defaultSort,direction:p.sortDirection==='asc'?1:-1};startingSortApplied=true;}
}
function refreshOptions() {
    const values={uiTheme:'theme',uiAccent:'accent',uiTextSize:'textSize',uiFont:'font',uiDensity:'density',uiCoverHeight:'coverHeight',uiReducedMotion:'reducedMotion',uiStartupTab:'startupTab',uiDefaultSort:'defaultSort',uiSortDirection:'sortDirection',uiDuelStars:'duelStarGuide'};
    for(const [id,key] of Object.entries(values)){const field=document.getElementById(id);if(!field)continue;if(field.type==='checkbox')field.checked=uiPreferences[key];else field.value=uiPreferences[key];}
    for(const col of LIST_COLUMNS)document.getElementById('uiColumn-'+col).checked=!uiPreferences.hiddenColumns.includes(col);
    document.getElementById('uiTextSizeValue').textContent=uiPreferences.textSize+' px';
    document.getElementById('uiCoverHeightValue').textContent=uiPreferences.coverHeight+' px';
    document.getElementById('recoverCloudLoad').disabled=!localStorage.getItem('reading_before_cloud_load');
    document.getElementById('battleRankingLimitInput').value=localStorage.getItem(BATTLE_LIMIT_KEY)||20;
    document.getElementById('duelWidth').innerHTML=widthOptions();
    document.getElementById('duelWidth').value=duelWidth();
    document.getElementById('optionsBattleOrder').value=normalizeBattleOrder(localStorage.getItem(BATTLE_ORDER_KEY));
    const constellation=settings.constellation||{};
    document.getElementById('optionsConstellationMode').value=['timeline','rating-pages','random'].includes(constellation.mode)?constellation.mode:'random';
    for(const [id,key] of Object.entries({optionsSeriesLines:'showSeriesLines',optionsAuthorLines:'showAuthorLines',optionsFavouriteGlow:'showFavoritesGlow'}))document.getElementById(id).checked=constellation[key]!==false;
}
for(const [id,key] of Object.entries({uiTheme:'theme',uiAccent:'accent',uiTextSize:'textSize',uiFont:'font',uiDensity:'density',uiCoverHeight:'coverHeight',uiReducedMotion:'reducedMotion',uiStartupTab:'startupTab',uiDefaultSort:'defaultSort',uiSortDirection:'sortDirection',uiDuelStars:'duelStarGuide'})) {
    const field=document.getElementById(id);
    field.addEventListener('input',()=>{
        uiPreferences[key]=field.type==='checkbox'?field.checked:field.value;saveUiPreferences();
        if(key==='defaultSort'||key==='sortDirection'){sortState={column:uiPreferences.defaultSort==='recent'?null:uiPreferences.defaultSort,direction:uiPreferences.sortDirection==='asc'?1:-1};renderTable();}
    });
}
for(const col of LIST_COLUMNS)document.getElementById('uiColumn-'+col).addEventListener('change',event=>{uiPreferences.hiddenColumns=uiPreferences.hiddenColumns.filter(v=>v!==col);if(!event.target.checked)uiPreferences.hiddenColumns.push(col);saveUiPreferences();});
document.getElementById('resetAppearance').addEventListener('click',()=>{for(const key of ['theme','accent','textSize','font','density','coverHeight','reducedMotion'])uiPreferences[key]=DEFAULT_UI_PREFERENCES[key];saveUiPreferences();});
document.getElementById('optionsBattleOrder').addEventListener('change',event=>saveBattleOrder(event.target.value));
document.getElementById('recoverCloudLoad').addEventListener('click',async()=>{
    const raw=localStorage.getItem('reading_before_cloud_load');if(!raw)return;
    if(!confirm('Restore the library from before the last cloud load? The cloud save will stay unchanged.'))return;
    try{await LibraryBackups.before('Before recovery');applyImportedData(JSON.parse(raw));setCloudFeedback('Previous local library restored.');}catch(error){setCloudFeedback('Recovery failed: '+error.message,true);}
});
const constellationControls={optionsConstellationMode:['mode','constellationMode'],optionsSeriesLines:['showSeriesLines','showSeriesLines'],optionsAuthorLines:['showAuthorLines','showAuthorLines'],optionsFavouriteGlow:['showFavoritesGlow','showFavoritesGlow']};
for(const [id,[key,originalId]] of Object.entries(constellationControls))document.getElementById(id).addEventListener('change',event=>{
    settings.constellation={...(settings.constellation||{}),[key]:event.target.type==='checkbox'?event.target.checked:event.target.value};
    saveSettingsToLocal();const original=document.getElementById(originalId);if(original){if(original.type==='checkbox')original.checked=settings.constellation[key];else original.value=settings.constellation[key];}
    if(constellationInitialized){cachedPositions={};renderConstellation(true);}
});
function filterSettings() {
    const query=document.getElementById('settingsSearch').value.trim().toLowerCase();let matches=0;
    document.querySelectorAll('.settings-section').forEach(section=>{section.hidden=query&&!section.textContent.toLowerCase().includes(query);if(!section.hidden)matches++;});
    document.getElementById('settingsNoResults').hidden=matches>0;
}
document.getElementById('settingsSearch').addEventListener('input',filterSettings);
document.querySelectorAll('[data-settings-target]').forEach(button=>button.addEventListener('click',()=>{document.getElementById('settingsSearch').value='';filterSettings();document.getElementById('settings-'+button.dataset.settingsTarget).scrollIntoView({behavior:document.body.classList.contains('reduce-motion')?'instant':'smooth',block:'start'});}));
matchMedia('(prefers-color-scheme: light)').addEventListener('change',()=>{if(uiPreferences.theme==='system')applyUiPreferences();});
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',applyUiPreferences);
