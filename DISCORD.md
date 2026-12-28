# Stats and feedback on Discord

- Stats: one card per game. It appears when the first hand is dealt and
  updates itself after every hand: players, time played, hands, when it
  started, last hand, biggest pot, type of game, who played. Its title says:
  - 🟢 Game in progress: the app is open on the phone that runs the game.
  - ⏸️ Not playing right now: that phone closed the app or is locked, and
    since when. It goes back to 🟢 if they return.
  - 🏁 Game over: they pressed "End session", left the game, started another
    one, or the table was deleted. Back to 🟢 if the game goes on after all. If you delete a table in Firebase while nobody has the
    app open, the card changes when that phone next opens it.
  A phone that dies or loses its internet can't tell Discord, so "Last hand"
  is the one to trust then.
- Feedback: what a player wrote, posted under their name.

Cards have the players' names in them, but no table codes. Games on your own computer or
with virtual players say "Test". In `js/config.js`, `PN.LAUNCH_HOOK` is where stats go and
`PN.FEEDBACK_HOOK` where feedback goes. Without the second, feedback goes to
the stats channel. With both empty, nothing is sent and the Feedback buttons
stay hidden.

## Create the webhooks

1. In Discord, make a server just for you, with a private channel for this.
2. Channel settings → **Integrations** → **Webhooks** → **New Webhook** →
   **Copy Webhook URL**.
3. A webhook only posts in its own channel. For feedback in another one, do
   step 2 again there.

## Option A: straight to Discord (1 minute)

Paste the addresses in `js/config.js`:
`PN.LAUNCH_HOOK = 'https://discord.com/api/webhooks/...';` for stats and
`PN.FEEDBACK_HOOK = 'https://discord.com/api/webhooks/...';` for feedback.

The site is public, so anyone who digs through it can find this address and
post in that channel (or delete the webhook). They can't read anything. If it
happens, delete the webhook and make a new one.

## Option B: keep the address secret (5 minutes, also free)

A tiny Cloudflare Worker sits in between, and only it knows the address.

1. Make a free account on https://dash.cloudflare.com, no bank card needed.
2. **Workers** → create a Worker, and replace its code with
   `tools/discord-relay.js`. Deploy.
3. In the Worker's settings, add two variables: a **secret** `WEBHOOK` with
   the Discord address, and `SITE` with the address of your site, like
   `https://yourname.github.io` (no slash or folder at the end). For feedback
   in its own channel, add that webhook as a secret `FEEDBACK_WEBHOOK`.
4. Paste the Worker's address (`https://....workers.dev`) in `js/config.js`
   as `PN.LAUNCH_HOOK`, and leave `PN.FEEDBACK_HOOK` empty: the Worker sorts
   the messages itself.

If you set this Worker up earlier, paste `tools/discord-relay.js` in it again
when that file changes.

People could still send fake stats and feedback through it, but nothing else.
