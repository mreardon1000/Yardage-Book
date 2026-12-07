# Golf Yardage Book

A phone-friendly yardage card for planning a golf trip. Enter baseline yardages once. The card shows carry adjusted for the course elevation and the temperature you expect, and the Gap column shows how far apart full swings are.

Everything stays in the browser. There is no account and no Yardage Book server.

## Install

Open the published site over HTTPS, then add it to your home screen. The first launch needs a connection so the app can save its files. After that it opens offline.

### iPhone and iPad (Safari)

1. Open the site in **Safari**.
2. Tap the **Share** button.
3. Scroll the share sheet and tap **Add to Home Screen**.
4. Leave the name as **Yardage Book** and tap **Add**.
5. Launch **Yardage Book** from the home screen.

If you update the site later, open the app while online. When a new version is ready, a bar at the top says **Reload**.

### Android (Chrome)

1. Open the site in **Chrome**.
2. Open Chrome's menu and choose **Install app** or **Add to Home screen**.
3. Confirm, then launch **Yardage Book** from the home screen or app drawer.

## How the yardages move

The card stores baseline yardages and displays them with this carry model:

- **+1.16% per 1,000 ft** of elevation
- **+1% per 10°F** away from **70°F**

The same sentence is shown on the card, with the percent coming from the elevation and temperature you have set. Sea level and 70°F leave the numbers unchanged. Hotter air and higher elevation add carry. Colder air shortens it.

The **Gap** column is the difference between this club's full swing and the next club's full swing. A gap of 10–16 yards is marked **good**. Under 10 is **tight**. Over 16 is **wide**. A negative gap is **overlap**. The words are part of the label, not only the color. Driver, woods, and hybrids are left out of the average. Wedges such as Pw, Gw, and Aw are included.

## Trip tools

- **Saved courses** set elevation. Two courses can share an elevation; the name follows the course you picked, not whichever course happens to be first.
- **Search** a course or town, or **Use my location**, to fill elevation. Location asks before the browser prompt. Offline, type the elevation yourself.
- **Use forecast temp** reads the afternoon temperature and the daily high for the trip place and round date. The slider always works and overrides a forecast.
- **What club for this distance?** names the closest Tee, Full, Contact, or Flighted shot under the current conditions, plus the nearest longer and shorter options.
- **PDF card** builds a 4 by 6 inch card on the phone and opens the share sheet when the browser allows it. Otherwise it downloads. **Print** is still there.
- **Backup** and **Restore** save every profile, course preset, and trip place in one JSON file. Restore asks before it replaces what is on the device. Deleting a profile and importing a CSV into the active bag also ask first.

## Your data

Profiles, courses, and settings are stored in `localStorage` under `golf_yardage_matrix_v2`. An older `golf_yardage_matrix_v1` bag is still imported into Profile 1. New fields (a stable id on each course, the selected course, and the trip place) are added when the app opens. The storage key does not change, so an existing bag is kept.

CSV export writes the yardages you see **and** baseline columns, plus a first line with the elevation and temperature. Import uses the baselines, so a file exported in Denver still comes back correctly at sea level. Older CSV files without that information are converted with the conditions on screen, and the confirm step says so. Edit the **Baseline** columns if you change a file by hand.

## Network calls

These are the only requests that leave the phone. They go to Open-Meteo, which does not need an API key. They are not sent when you are offline.

| When | Request |
| --- | --- |
| Place search | `GET https://geocoding-api.open-meteo.com/v1/search?name=…&count=5&language=en&format=json` |
| Elevation from coordinates | `GET https://api.open-meteo.com/v1/elevation?latitude=…&longitude=…` |
| Forecast temperature | `GET https://api.open-meteo.com/v1/forecast?latitude=…&longitude=…&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&timezone=auto&start_date=YYYY-MM-DD&end_date=YYYY-MM-DD` |

Fonts, CSS, and icons are files in this project. The app does not load Tailwind or Google Fonts from the network.

## Project files

`index.html` is the page. `styles.css` is the compiled stylesheet (committed so GitHub Pages can serve the site with no build). `js/logic.js` is the yardage, CSV, and backup code. `js/pdf.js` builds the card. `js/app.js` is the interface. `sw.js` caches the app for offline use and checks the network first so an update can load. `fonts/` holds Inter and IBM Plex Mono (SIL Open Font License; see the license files in that folder). `icons/` holds the home-screen icons, including a maskable icon, a 180×180 Apple touch icon, and a 1024×1024 opaque icon with square corners for a future store build.

## Rebuild the CSS

After you change classes in `index.html` or `js/`, rebuild the stylesheet and commit `styles.css`:

```bash
npm install
npm run build:css
npm test
```

`npm test` checks the yardage math, club classification, CSV round trip, backup validation, lookup, and the PDF page size. GitHub Pages serves the static files as they are; it does not run this build.
