<p align="center">
  <img src="assets/logo-fraccacreta.jpg" alt="ITES A. Fraccacreta – San Severo" width="140">
</p>

<h1 align="center">Escape Room Erasmus</h1>
<p align="center"><b>A timed monument hunt for your phone</b><br>Erasmus+ project · ITES “A. Fraccacreta”, San Severo (Italy) &amp; partners from Spain</p>

<p align="center">
  <a href="https://ronyxdumb.github.io/EscapeRoomSPN/"><b>▶ Play now: ronyxdumb.github.io/EscapeRoomSPN</b></a>
</p>

---

## How to play

**One phone per group.** The phones are not connected: each group follows its own route.

1. Open the link, tap **Start** and write your **group name**.
2. Read the **clue** and walk to the monument. The phone's **GPS** unlocks *We have arrived* when you are close (about 80 m).
3. Read the **text** of the stage together (all the answers are in it – split it so everyone looks for one answer), then answer the **questions** one by one with **Check answer**.
4. At the end you get your **result**: tap **Send on WhatsApp** (or **Save image**) and post it in the class group. The teacher announces the winners.

### Scoring – answering well matters most

| Right answer at… | Points |
|---|---|
| 1st try | **100** |
| 2nd try | 40 |
| later | 0 |

Guessing does not pay: take your time and talk with your group. **Same points? The fastest group wins** (the time is on the result image). Time limit: 120 minutes (`durationMinutes` in the data file).

- 🗺️ **OpenStreetMap** street map (no API key), zoomed in at street level on you and the next stage, plus a **Directions** button (Google Maps, walking).
- 🧪 **Demo** button on the map: try the game at school without walking (*Go to stage*).
- 🌗 iPhone-style design, light and dark mode, animations.
- 💾 Progress is saved on the phone: if you close the page, the game continues where you left it.
- 🇬🇧 The whole game is in **English**.

## The route in Lucera (about 2 km) – 5 stages, 20 questions

1. **Lucera's History** – read at the start, no walking (5 questions)
2. **Roman Amphitheatre** – Viale Augusto (4)
3. **Lucera's Cathedral** – Piazza Duomo (4)
4. **Saint Francis' Church** – Piazza Tribunali (3)
5. **Lucera's Castle** – the fortress on Albano Hill (4)

The reading texts for the groups, **without questions and answer keys**, are in [`texts/`](texts/) (Word files) – you can print them or share them with the groups.

> Before the game, a teacher should walk the route once with Demo **off** to check that every stage unlocks.

## Install it as an app

- **Android (Chrome):** open the link → menu ⋮ → **Install app** / *Add to Home screen*.
- **iPhone (Safari):** open the link → **Share** → **Add to Home Screen**.

## Change the monuments

Edit [`data/monuments.json`](data/monuments.json) (on GitHub: open the file → ✏️ → *Commit changes*).

- `durationMinutes` – game time (now 120)
- `arriveMeters` – how close you must be to a stage (default 80 m; a stage can have its own `"radius"`, e.g. 220 for the big fortress)
- `stages` – the list of stages, in order:

```jsonc
{
  "id": "cathedral",                   // short unique name, no spaces
  "city": "Lucera",
  "lat": 41.50803, "lng": 15.335,      // from Google Maps: long press on the place → copy the numbers
                                       // (no lat/lng = a stage you do without walking, like "History")
  "name": "Lucera's Cathedral",
  "hint": "Walk into the old town…",   // clue to find the place
  "text": ["## Site and dedication",   // reading text: one paragraph per line, "## " = heading
           "The church is located…"],
  "questions": [
    { "question": "Why is the cathedral also known as Santa Maria della Vittoria?",
      "options": ["…", "…", "…", "…"],
      "answer": 1 }                    // position of the right option: 0 = first, 1 = second…
  ]
}
```

If the file has a mistake, the game shows which stage and field is wrong.

## Publish (GitHub Pages)

Repository **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**. After a minute the game is online (HTTPS, so the GPS works).
When you publish changes, bump `VERSION` in `sw.js` so installed apps update.

## For developers

Static site, no build step: `index.html`, `css/app.css`, `js/app.js` (game), `js/monuments.js` (data reader), `sw.js` (offline / installable), `manifest.webmanifest`, Leaflet in `js/vendor/`.

```bash
npm run serve   # http://localhost:5173
npm test        # checks the data file + plays a full game in a headless browser (Playwright)
```

---

<p align="center">
  <img src="assets/eu-cofunded.jpg" alt="Co-funded by the European Union" width="320">
</p>
<p align="center"><sub>Co-funded by the European Union. Views and opinions expressed are however those of the author(s) only and do not necessarily reflect those of the European Union or the European Education and Culture Executive Agency (EACEA). Neither the European Union nor EACEA can be held responsible for them.<br>Map data © OpenStreetMap contributors.</sub></p>
