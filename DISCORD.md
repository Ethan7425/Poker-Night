# A Discord message when a game starts

Each time someone starts a game, you get a line like
"♠️ New game: 5 players, cash game, own phones, cards in the app, FR".
No names and no table codes are sent. While `PN.LAUNCH_HOOK` in `js/config.js`
is empty, nothing is sent at all.

## Create the webhook

1. In Discord, make a server just for you, with a private channel for this.
2. Channel settings → **Integrations** → **Webhooks** → **New Webhook** →
   **Copy Webhook URL**.

## Option A: straight to Discord (1 minute)

Paste the address in `js/config.js`:
`PN.LAUNCH_HOOK = 'https://discord.com/api/webhooks/...';`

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
   `https://yourname.github.io` (no slash or folder at the end).
4. Paste the Worker's address (`https://....workers.dev`) in `js/config.js`
   as `PN.LAUNCH_HOOK`.

People could still send fake "New game" lines through it, but nothing else.
