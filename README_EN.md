# TimeKeeper · Meeting timer

[Open TimeKeeper](https://guoqunabc.github.io/timekeeper/) · [简体中文](README.md)

Open `index.html` in a modern browser. Keep the `src` and `fonts` folders beside it. No server, network or runtime dependencies are required.

## Skins

Choose **Settings → Skin** and save. Appearance (light/dark) is independent. Changing skins preserves the timer, agenda and records.

- **Classic** keeps the original inputs and visible records. Lock hides records but is unavailable after the timer finishes. Choose another skin for private records. This is the default on first migration from legacy data.
- **Orbit** uses a starry horizon and auto-hiding controls. New users start in dark mode with this skin.
- **Anime** has soft gradients, candy-colored controls and a mint progress bar. Try light mode for a fresh mint and pink palette.
- **Winter** frames the timer with snowy peaks and ice-blue controls. Switch between a northern sky at night and a soft winter dawn. Snow speeds up at each alert threshold and freezes on pause. Turn visual effects off to disable snowfall.

## Run a meeting

- Click the title or digits to set a quick timer. Speaker and topic are optional. Click **Settings → Language** to change language.
- Open **Agenda** to enter items or import [CSV](example.csv) (header required, UTF-8 or GBK) or [JSON](example.json) (UTF-8 array or object with a `speakers` array). Enter a topic or speaker and a duration from 00:01 to 999:59. Drag or use arrows to reorder, then apply. While a meeting is underway, edits affect future items only and imports append.
- Use fullscreen for projection. In Orbit, Anime and Winter, controls fade after about three seconds of inactivity while running. Move the pointer or tap blank space to show them again. Open panels are visible on the same screen.
- Orbit, Anime and Winter have one-minute adjustment buttons. Click the running clock or the more menu for five-minute steps, schedule estimates and navigation. At zero the timer counts up in red. Confirm **End** to save a record and load the next item. Start it manually when ready.
- Skip does not save a record. Undo the most recent end, skip or back action from the more menu before starting again. Undoing an end removes its record and restores a paused timer.
- Open Agenda between items to return to quick timing. Your last agenda remains available.

The meeting starts when you start or skip the first item. The projected end includes the current remaining time and future items. Drift compares it with the meeting start plus planned durations. Pauses and transitions affect the meeting estimate but do not count as speaking time. Durations are shown in minutes and seconds.

Settings include short (30s/10s), standard (2m/30s), long (5m/1m) and custom alerts. Yellow and orange indicate the two warnings; red with a plus sign indicates overtime. Choose gentle pulses, continuous flashing or color only. Reduced motion overrides animations. Chimes are optional and may need another interaction after a reload. Screen wake lock depends on browser and device support.

## Motion and gestures

In Orbit, Anime and Winter, **Settings → Visual effects** offers Full (default), Subtle or Off. Reduced motion overrides decorative animations. Orbit uses a slim progress bar and reverses its digit rolls in overtime. Anime features a mint progress bar and playful digits. Classic retains direct digit updates and separate alert settings.

In Orbit, Anime and Winter, before starting a quick timer, drag or scroll on minutes or seconds. A tap still opens precise entry. Hold either minute button, then slide and release or tap to select 10s, 30s, 1m, 2m, 5m or 10m. Press R during a talk for a brief time reminder. The timing menu offers two additional cues for summarizing and wrapping up.

## Keyboard

Space starts, pauses or resumes. Enter ends or confirms. Use +/− for minute adjustments, A for agenda, F for fullscreen, L to lock or unlock, Esc to cancel, and ? for shortcuts. On touchscreens hold the unlock button. Dialogs and focused controls take precedence.

## Local data

Records export as CSV or JSON with stable record and meeting IDs, ISO timestamps and durations in seconds. Unknown planned, adjusted and paused durations are blank in CSV and `null` in JSON. Missing actual and overtime values default to zero. Migration to `timekeeper.v2` preserves the old keys but skips legacy timer state older than 12 hours. A running timer includes time spent away from the page.

Use one window. Browser profiles and local file paths may have separate storage. Export after meetings and before reloading if a save warning appears.

Run `bash tests/运行测试.sh` with Node.js to test the engine and file formats. See the [test guide](tests/测试说明.md) for browser checks.

[MIT License](LICENSE)
