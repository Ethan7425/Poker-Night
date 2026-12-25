# Playing with one phone each

The phones sync through a Firebase Realtime Database. The free "Spark" plan is
enough: no bank card, up to 100 phones at once.

## 1. Create the database

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. Create a project, any name. Turn Google Analytics off, you don't need it.
3. In the left menu, open **Realtime Database** (not "Firestore"), then
   **Create database**.
4. Pick the location closest to you, then **Start in locked mode**, then
   **Enable**.

## 2. Allow the game to use it

1. Still in Realtime Database, open the **Rules** tab.
2. Replace everything with the contents of `firebase-rules.json`.
3. Click **Publish**.

## 3. Connect the site

1. Open the **Data** tab and copy the address at the top. It looks like
   `https://something-default-rtdb.europe-west1.firebasedatabase.app`.
2. Paste it between the quotes in `js/config.js`:
   `PN.DATABASE_URL = 'https://...';`
3. Commit and push. The site must be served over https (GitHub Pages is fine).

The address is not a secret. Anyone who knows a table's 4-letter code can join
it, so this is meant for friends, not strangers.

## Clean-up

Opening a new table deletes the previous one you hosted. To wipe everything,
delete `rooms` in the **Data** tab.
