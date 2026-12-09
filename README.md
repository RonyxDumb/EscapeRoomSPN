<p align="center">
  <img src="assets/logo-fraccacreta.jpg" alt="ITES A. Fraccacreta – San Severo" width="140">
</p>

<h1 align="center">Escape Room Erasmus</h1>
<p align="center"><b>A timed monument hunt for phones</b><br>Erasmus+ project · ITES “A. Fraccacreta”, San Severo (Italy) &amp; partners from Spain</p>

<p align="center">
  <a href="https://ronyxdumb.github.io/EscapeRoomSPN/"><b>▶ Play now: ronyxdumb.github.io/EscapeRoomSPN</b></a>
</p>

---

## What is it?

Groups of students walk around the city to find **monuments**. At each stage the group:

1. reads a **clue** and walks to the place (the phone's **GPS** checks that you are within 150 m);
2. reads a short **explanation** to the group;
3. answers a **question** – the right answer gives up to **100 points** (−25 for each wrong try).

The game has a **countdown**. When the time is over, **only the admins** see the ranking and the winner, and they announce it.

- 📱 Works on any phone browser, and can be **installed like an app**.
- 👥 Made for **20+ phones**: **5 groups**, each with **1 admin** (the group leader) and its players.
- 🔄 Everything updates **live** on every phone.
- 🗺️ Map with **streets and street names** (dark, light or satellite), plus a **Directions** button.
- 🇬🇧 The whole game is in **English**.

## How to play

| Who | What to do |
|---|---|
| **Host admin** (1 teacher/leader) | *Admin login* → *Create game* (name, minutes) → you get your **group code** (e.g. `FR-7KQ2`). When all groups are ready, press **Start game**. |
| **Other admins** (one per group) | *Admin login* → *Add my group* → give your **group code** to your players. |
| **Players** | Tap **Start!** → type the **group code** and your **name** → wait for the start. |
| **During the game** | Only the group admin presses *We have arrived* and answers. Players see the map, the clue and the progress. |

> 💡 **Demo** mode (button on the map) lets you test at school without walking: *Go to stage* moves you to the monument.

## Install it as an app

- **Android (Chrome):** open the link → menu ⋮ → **Install app** / *Add to Home screen*.
- **iPhone (Safari):** open the link → **Share** → **Add to Home Screen**.

## One-time setup (≈ 15 minutes)

The game uses **Firebase** (free *Spark* plan) for live data, logins and security rules.

1. Go to <https://console.firebase.google.com> → **Add project** (e.g. `escape-room-erasmus`).
2. **Authentication** → *Get started* → *Sign-in method* → enable **Email/Password** and **Anonymous**.
3. **Authentication → Users → Add user**: create **one account per group admin** (5 accounts, e.g. `leader1@yourschool.it` + a password). Copy each **User UID**.
4. **Authentication → Settings → Authorized domains** → add `ronyxdumb.github.io`.
5. **Firestore Database** → *Create database* → production mode → a European location (e.g. `eur3`).
6. **Firestore → Data** → *Start collection* `admins` → *Document ID* = the **User UID** → field `name` (string) = the leader's name. Repeat for every admin.
7. **Firestore → Rules** → delete everything, paste the content of [`firestore.rules`](firestore.rules) → **Publish**.
8. **Project settings ⚙ → Your apps → Web `</>`** → register the app → copy the `firebaseConfig` values into [`js/firebase-config.js`](js/firebase-config.js) (you can edit it directly on GitHub with the ✏️ button) → *Commit*.

After about a minute the site at the link above is ready. 🎉

> Passwords are **never** stored in the code: Firebase checks them on its servers. To remove an admin, delete their document in `admins` (or the user in Authentication).

## Change the monuments

Edit [`data/monuments.json`](data/monuments.json). Each stage looks like this:

```jsonc
{
  "id": "castel",                      // short unique name, no spaces
  "city": "Andria",
  "lat": 41.0848, "lng": 16.2711,      // from Google Maps: right click → copy the numbers
  "name": "Castel del Monte",
  "hint": "A stone crown on the hill…",
  "info": "Built around 1240…",        // read aloud to the group
  "question": "What shape is the plan of Castel del Monte?",
  "options": ["Square", "Octagonal", "Circular"],
  "answer": 1                          // position of the right option: 0 = first, 1 = second…
}
```

`arriveMeters` (top of the file) is how close the group must be to a stage (default 150 m).
If the file has a mistake, the game shows exactly which stage and field is wrong. Do not change the file while a game is running.

## Security (what the server checks)

The rules in [`firestore.rules`](firestore.rules) run on Firebase's servers, not on the phones:

- only accounts listed in `admins` can create games, groups and answers; players can only join with a valid group code;
- each admin can change **only their own group**, and never more than +100 points at a time;
- the start time is the **server time**, and no points are accepted after the time is over;
- **points and the ranking can be read only by admins**, so players cannot see the winner;
- group codes cannot be listed.

## For developers

Static site, no build step: `index.html`, `css/`, `js/app.js` (game), `js/monuments.js` (data reader), `sw.js` (offline/installable), `manifest.webmanifest`. Firebase SDK and Leaflet are bundled in `js/vendor/`.

```bash
npm install
npm test             # data file + security rules + end-to-end test on the Firebase emulators
# play locally against the emulators:
npx firebase emulators:start --only firestore,auth --project demo-escaperoom
python3 -m http.server 5173   # then open http://localhost:5173/?emu
```

When you publish changes, bump `VERSION` in `sw.js` so installed apps update.

---

<p align="center">
  <img src="assets/eu-cofunded.jpg" alt="Co-funded by the European Union" width="320">
</p>
<p align="center"><sub>Co-funded by the European Union. Views and opinions expressed are however those of the author(s) only and do not necessarily reflect those of the European Union or the European Education and Culture Executive Agency (EACEA). Neither the European Union nor EACEA can be held responsible for them.<br>Map data © OpenStreetMap contributors, © CARTO, © Esri.</sub></p>
