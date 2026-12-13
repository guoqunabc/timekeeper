# TimeKeeper · Meeting timer

[Open TimeKeeper](https://guoqunabc.github.io/timekeeper/) · [简体中文](README.md)

Open `index.html` in a modern browser. Keep the `src` and `fonts` folders beside it. No server, network or runtime dependencies are required.

## Skins

Choose **Settings → Skin** and save. Appearance (light/dark) is independent. Changing skins preserves the timer, agenda and records.

- **Classic** keeps the original inputs and visible records. Lock to hide records before projecting. This is the default on first migration from legacy data.
- **Orbit** uses a starry horizon and auto-hiding controls. This is the default for new users.
- **Anime** has soft gradients, candy-colored controls and a mint progress bar. Try light mode for a fresh mint and pink palette.

## Run a meeting

- Click the title or digits to set a quick timer. Speaker and topic are optional. Click **Settings → Language** to change language.
- Open **Agenda** to enter items or import [CSV](example.csv) (UTF-8 or GBK) or [JSON](example.json). Enter a topic or speaker and a duration from 00:01 to 999:59. Drag or use arrows to reorder, then apply. While a meeting is underway, edits affect future items only and imports append.
- Use fullscreen for projection. In Orbit and Anime, controls fade after about three seconds of inactivity while running. Move the pointer or tap blank space to show them again. Open panels are visible on the same screen.
- Use the minute buttons for quick adjustments. Click the running clock or the more menu for five-minute steps, schedule estimates and navigation. At zero the timer counts up in red. Confirm **End** to save a record and load the next item. Start it manually when ready.
- Skip does not save a record. Undo the most recent end, skip or back action from the more menu before starting again. Undoing an end removes its record and restores a paused timer.
- Open Agenda between items to return to quick timing. Your last agenda remains available.

The projected end includes the current remaining time and future items. Drift compares it with the meeting start plus planned durations. Pauses and transitions affect the meeting estimate but do not count as speaking time. Durations are shown in minutes and seconds.

Settings include short (30s/10s), standard (2m/30s), long (5m/1m) and custom alerts. Yellow and orange indicate the two warnings; red with a plus sign indicates overtime. Choose gentle pulses, continuous flashing or color only. Reduced motion overrides animations. Chimes are optional and may need another interaction after a reload. Screen wake lock depends on browser and device support.

## Motion and gestures

In **Settings → Visual effects**, choose Subtle (default), Full or Off. Reduced motion overrides decorative animations. Orbit uses a slim progress bar and reverses its digit rolls in overtime. Anime features a mint progress bar and playful digits. Classic retains direct digit updates and separate alert settings.

Before starting a quick timer, drag or scroll on minutes or seconds. A tap still opens precise entry. Hold either minute button, then slide and release or tap to select 10s, 30s, 1m, 2m, 5m or 10m. Press R during a talk for a brief time reminder. The timing menu offers two additional cues for summarizing and wrapping up.

## Keyboard

Space starts, pauses or resumes. Enter ends or confirms. Use +/− for minute adjustments, A for agenda, F for fullscreen, L to lock or unlock, Esc to cancel, and ? for shortcuts. On touchscreens hold the unlock button. Dialogs and focused controls take precedence.

## Local data

Records export as CSV or JSON with stable record and meeting IDs, ISO timestamps and durations in seconds. Unknown legacy durations are blank in CSV and `null` in JSON. On first launch the app reads legacy browser keys and writes the new `timekeeper.v2` snapshot without removing the originals. A running timer includes time spent away from the page.

Use one window. Browser profiles and local file paths may have separate storage. Export after meetings and before reloading if a save warning appears.

Run `bash tests/运行测试.sh` with a recent Node.js runtime to test the engine and file formats. Set `RUN_BROWSER=1` with Playwright and Chromium available to include offline browser checks. Set `CHROME_CHANNEL=chrome` to use installed Chrome.

[MIT License](LICENSE)
