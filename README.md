# Iron 30

One heavy lift, then about 30 minutes of full-body conditioning. A personal workout app: no account, no server, works offline.

The whole app is `index.html`. The other files are the icon, the install manifest and the offline cache.

## Put it on an iPhone

1. Serve this folder with GitHub Pages: Settings, Pages, Deploy from a branch, `main`, `/ (root)`.
2. Open the Pages address in Safari.
3. Tap Share, then Add to Home Screen. Open it from the icon before logging anything: the installed app has its own storage, separate from Safari.

## Data

- Workouts live in `localStorage` on the phone. Every tap and keystroke is saved as it happens.
- Deleting the app or losing the phone deletes that data. Save a JSON backup after workouts and keep it in Files or iCloud Drive.
- Importing JSON or CSV adds missing workouts and never overwrites existing ones.

## Sound

Turn the silent switch off to hear beeps, or turn on "Play in silent mode" in Settings, which may pause music.
Keep the app open during a circuit: iOS mutes web apps when the phone locks. The timer itself stays correct.

## Test

    node test/run.js

Needs Playwright with Chromium.
