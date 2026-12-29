// Controls that do not rely on desktop drag-and-drop.
document.addEventListener('DOMContentLoaded', () => {
    const favourites=document.getElementById('favouritesContainer');
    function decorateFavourites() {
        if(window.__sharedView)return;
        for(const card of favourites.querySelectorAll('.book-card[data-book-id]')) {
            if(card.querySelector('.favorite-move'))continue;
            const controls=document.createElement('div');controls.className='favorite-move';
            for(const [label,direction] of [['Move earlier',-1],['Move later',1]]) {
                const button=document.createElement('button');button.textContent=direction<0?'←':'→';button.setAttribute('aria-label',label);
                button.addEventListener('click',event=>{
                    event.stopPropagation();event.preventDefault();
                    const id=Number(card.dataset.bookId),index=profile.favourites.indexOf(id),next=index+direction;
                    if(index<0||next<0||next>=profile.favourites.length)return;
                    [profile.favourites[index],profile.favourites[next]]=[profile.favourites[next],profile.favourites[index]];
                    localStorage.setItem(PROFILE_KEY,JSON.stringify(profile));renderFavourites();
                });controls.appendChild(button);
            }
            controls.addEventListener('touchstart',event=>event.stopPropagation(),{passive:true});
            card.appendChild(controls);
        }
    }
    new MutationObserver(decorateFavourites).observe(favourites,{childList:true,subtree:true});
    decorateFavourites();
    const quotesContainer=document.getElementById('quotesContainer');
    function decorateQuotes() {
        for(const item of quotesContainer.querySelectorAll('.quote-item[draggable="true"]')) {
            if(item.querySelector('.quote-move'))continue;
            const controls=document.createElement('div');controls.className='quote-move';
            for(const [label,direction] of [['Move quote up',-1],['Move quote down',1]]) {
                const button=document.createElement('button');button.textContent=direction<0?'↑':'↓';button.setAttribute('aria-label',label);
                button.addEventListener('click',()=>{
                    const neighbor=direction<0?item.previousElementSibling:item.nextElementSibling;if(!neighbor)return;
                    if(direction<0)neighbor.before(item);else neighbor.after(item);
                    saveCustomOrder(quotesContainer);
                });controls.appendChild(button);
            }item.appendChild(controls);
        }
    }
    new MutationObserver(decorateQuotes).observe(quotesContainer,{childList:true,subtree:true});
    decorateQuotes();
});
