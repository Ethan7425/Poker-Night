// Needed to play with one phone each: the address of your
// Firebase Realtime Database (see FIREBASE.md). It is not a secret.
// Example: 'https://poker-night-1234-default-rtdb.europe-west1.firebasedatabase.app'
(function (PN) {

PN.DATABASE_URL = 'https://poker-nights-9522b-default-rtdb.europe-west1.firebasedatabase.app/';

// Optional. A Discord webhook (or relay, see DISCORD.md) that gets a short
// message whenever a game starts. Empty = nothing is ever sent.
PN.LAUNCH_HOOK = '';

})(window.PN = window.PN || {});
