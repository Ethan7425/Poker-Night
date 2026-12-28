// Needed to play with one phone each: the address of your
// Firebase Realtime Database (see FIREBASE.md). It is not a secret.
// Example: 'https://poker-night-1234-default-rtdb.europe-west1.firebasedatabase.app'
(function (PN) {

PN.DATABASE_URL = 'https://poker-nights-9522b-default-rtdb.europe-west1.firebasedatabase.app/';

// Optional. The Discord webhook (or relay, see DISCORD.md) of the channel that
// gets game stats. Empty = no stats are sent.
PN.LAUNCH_HOOK = 'https://discord.com/api/webhooks/1587063517423345807/Z2YGEudLyUu-7iT-9ce0qZfjjCua7ewVFYsN3wwH0yv_6fsg4l9Nj5abUmI-ttTxKzzC';

// Optional. The webhook of the channel that gets players' feedback. Empty =
// feedback goes to the stats channel. Both empty = no Feedback buttons.
PN.FEEDBACK_HOOK = 'https://discord.com/api/webhooks/1587051735283802114/gLqYzBWwCuM1BMFRIqDArcVv7syiCvZpvlXXUjXFgZmaITnVMfVcsnyW63OuBMQJH2Yw';

})(window.PN = window.PN || {});
