auth.onAuthStateChanged(user => {
    currentUser = user;
    if(user)document.getElementById("authPassword").value="";
    const syncStatus = document.getElementById("syncStatus");
    const signInBtn = document.getElementById("signInBtn");
    const signUpBtn = document.getElementById("signUpBtn");
    const signOutBtn = document.getElementById("signOutBtn");
    const cloudButtons = document.getElementById("cloudButtons");

    if (user) {
        userRef = db.ref("users/" + user.uid);
        syncStatus.textContent = `Signed in as ${user.email} (manual sync)`;
        signInBtn.style.display = "none";
        signUpBtn.style.display = "none";
        signOutBtn.style.display = "inline-block";
        cloudButtons.style.display = "block";
    } else {
        userRef = null;
        syncStatus.textContent = "Not signed in (local only)";
        signInBtn.style.display = "inline-block";
        signUpBtn.style.display = "inline-block";
        signOutBtn.style.display = "none";
        cloudButtons.style.display = "none";
    }
    // The local app initializes separately; auth changes only update account UI.
});
