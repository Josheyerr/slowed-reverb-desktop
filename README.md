<p align="center">
  <img src="https://raw.githubusercontent.com/Josheyerr/slowed-reverb-desktop/main/build/icon.png" alt="Slowed + Reverb" width="128" />
</p>

<h1 align="center">Slowed + Reverb</h1>

<p align="center">
  <strong>Turn any song into a slowed + reverb remix in seconds, right on your PC.</strong><br />
  Drop in a file or paste a YouTube / TikTok link, pick a vibe, hit export.
</p>

<p align="center">
  <a href="https://github.com/Josheyerr/slowed-reverb-desktop/releases/latest">
    <img src="https://img.shields.io/github/v/release/Josheyerr/slowed-reverb-desktop?style=for-the-badge&label=Latest&color=b69cff&labelColor=15131d" alt="Latest release" />
  </a>
  <a href="https://github.com/Josheyerr/slowed-reverb-desktop/releases">
    <img src="https://img.shields.io/github/downloads/Josheyerr/slowed-reverb-desktop/total?style=for-the-badge&label=Downloads&color=e3a6d9&labelColor=15131d" alt="Downloads" />
  </a>
  <img src="https://img.shields.io/badge/Windows_10%20%2F%2011-x64-15131d?style=for-the-badge&logo=windows&logoColor=efecf7" alt="Windows 10/11 x64" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-ffb38a?style=for-the-badge&labelColor=15131d" alt="MIT License" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/Josheyerr/slowed-reverb-desktop/releases/latest">
    <img src="https://img.shields.io/badge/⬇_Download_for_Windows-free-b69cff?style=for-the-badge&labelColor=15131d" alt="Download for Windows" />
  </a>
</p>

<p align="center">
  <a href="#-get-started">Get started</a> ·
  <a href="#-what-it-can-do">Features</a> ·
  <a href="#%EF%B8%8F-keyboard-shortcuts">Shortcuts</a> ·
  <a href="#-help--faq">Help</a> ·
  <a href="#-for-advanced-users">Advanced</a> ·
  <a href="CHANGELOG.md">What's new</a>
</p>

---

## 🚀 Get started

1. **Download** `slowed-reverb-desktop-setup-x.x.x.exe` from the [latest release](https://github.com/Josheyerr/slowed-reverb-desktop/releases/latest).
2. **Run the installer.** If Windows shows *"Windows protected your PC"*, click **More info → Run anyway**. The app is free and open source, just not code-signed (signing certificates cost money).
3. **Add a song**: drag it onto the window, click **Add files**, or paste a YouTube / TikTok link.
4. **Pick a preset** like *Slowed + Reverb* or *Nightcore*, or tweak the sliders yourself. You hear changes instantly.
5. **Export** as MP3 or WAV. Done. 🎧

The app updates itself. When a new version is ready you'll see a **Restart now** button.

---

## ✨ What it can do

| | |
|:--|:--|
| 🎵 **Open almost anything** | MP3, WAV, FLAC, M4A, OGG and other audio files, plus video files (it pulls the audio out). No codecs to install. |
| 🔗 **YouTube & TikTok links** | Paste a link and the audio is downloaded straight into your library. |
| 🐢 **Speed** | Slow down or speed up from 0.5× to 1.5×. Pitch drops with the speed for the classic slowed sound, or switch on **Keep original pitch** to change tempo only. |
| 🎚️ **Pitch shift** | Move the key up or down by up to 12 semitones, on its own or together with speed. |
| 🌌 **Reverb** | Amount, room size and pre-delay, from a subtle room to a huge, dreamy hall. |
| 🔊 **Bass boost & EQ** | Bass boost plus a 4-band EQ (low, low-mid, high-mid, high). |
| 🎛️ **Presets** | Slowed + Reverb, Nightcore, Off, plus your own saved presets. |
| 🔁 **Remix / Original** | Flip between your remix and the untouched song to compare. |
| 💾 **Export** | MP3 (high quality) or WAV, one song or your whole library at once. |
| 🔒 **Private** | Everything happens on your PC. Nothing is uploaded. |

---

## ⌨️ Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` | Play / pause |
| `←` / `→` | Skip back / forward 5 seconds |
| `Home` | Back to the start |
| `B` | Switch between Remix and Original |
| `Ctrl` + `O` | Add files |
| `Ctrl` + `E` | Export |
| Double-click a slider | Reset it |
| Click a slider's value | Type an exact number |

---

## 💬 Help & FAQ

<details>
<summary><b>Windows says "Windows protected your PC"</b></summary>

That's SmartScreen warning about an unsigned app. Click **More info → Run anyway**. Every release is built from the source code in this repo.
</details>

<details>
<summary><b>The app doesn't open, or I have to click it several times</b></summary>

Fixed in **v1.0.9**. Update to the latest version. If it still happens, open Task Manager, end every `Slowed + Reverb` process, and launch it again.
</details>

<details>
<summary><b>A file says "Couldn't open"</b></summary>

The file may be damaged, or it might be a format with no audio in it. Try converting it to MP3 or WAV first. If a normal file fails, please <a href="https://github.com/Josheyerr/slowed-reverb-desktop/issues/new/choose">open an issue</a>.
</details>

<details>
<summary><b>A YouTube or TikTok link won't download</b></summary>

These sites change often. Try again in a few minutes, make sure the video is public, and update the app (new versions ship a newer downloader). Private, age-restricted or region-locked videos may not work.
</details>

<details>
<summary><b>Update check failed</b></summary>

Usually that just means a new release was still uploading, or your internet dropped. The app retries on its own after a few minutes. You can also click the ⚙️ icon → **Check for updates**.
</details>

<details>
<summary><b>Does exporting change the volume?</b></summary>

No. The volume slider only affects what you hear while previewing. Exports are always at full level.
</details>

<details>
<summary><b>How do I uninstall?</b></summary>

Windows Settings → Apps → *Slowed + Reverb* → Uninstall. It asks whether to keep your saved presets.
</details>

---

## 🧠 For advanced users

<details>
<summary><b>Signal chain</b></summary>

Live preview and export run the same chain, so what you hear is what you get:

```
source ─► speed / pitch ─► bass shelf ─► EQ ×4 ─┬─► dry ──────────────┬─► out
                                                 └─► convolver ► wet ──┘
```

- **Speed, pitch follows** (default): plain resampling through `AudioBufferSourceNode.playbackRate`. Tempo and pitch move together, like a turntable.
- **Keep original pitch** or **pitch shift**: SoundTouch (WSOLA time-stretch + rate transposer). Tempo = speed; pitch = semitone offset (× speed when *Keep original pitch* is off).
- **Reverb**: convolution with a generated impulse response (stereo white noise with an exponential decay envelope). *Room size* is the decay length; *pre-delay* is the gap before it starts. Wet + dry always sum to 1.
- **Bass boost**: low-shelf at 160 Hz.
- **A/B (Original)**: bypasses everything and plays at 1×.
</details>

<details>
<summary><b>Parameters & ranges</b></summary>

| Parameter | Range | Default | Slowed + Reverb | Nightcore |
|---|---|---|---|---|
| Speed | 0.50× – 1.50× | 1.00× | 0.80× | 1.20× |
| Pitch shift | −12 – +12 semitones | 0 | 0 | 0 |
| Reverb amount (wet) | 0 – 100 % | 0 % | 40 % | 0 % |
| Room size (decay) | 0.5 – 10 s | 5 s | 5 s | 5 s |
| Pre-delay | 0 – 100 ms | 10 ms | 10 ms | 10 ms |
| Bass boost | 0 – +10 dB @ 160 Hz | 0 dB | 0 dB | 0 dB |
| EQ low (shelf, 80 Hz, Q 0.7) | ±12 dB | 0 | 0 | 0 |
| EQ low-mid (peak, 400 Hz, Q 1) | ±12 dB | 0 | 0 | 0 |
| EQ high-mid (peak, 2.5 kHz, Q 1) | ±12 dB | 0 | 0 | 0 |
| EQ high (shelf, 8 kHz, Q 0.7) | ±12 dB | 0 | 0 | 0 |

Arrow keys nudge a focused slider by one step (`Shift` = ×10, `PgUp`/`PgDn` = 10 %).
</details>

<details>
<summary><b>Import & export details</b></summary>

- **Decoding**: Chromium's decoder first; anything it can't read goes through the bundled **FFmpeg** (to 32-bit float PCM), so most audio/video containers work.
- **Links**: YouTube via bundled **yt-dlp** (best audio, remuxed to M4A); TikTok via ssstik.io. Downloads go to a temp folder that's cleaned up when the app closes.
- **WAV export**: 16-bit PCM stereo at your audio device's sample rate (usually 48 kHz).
- **MP3 export**: FFmpeg + LAME VBR **V0** (~245 kbps average).
- **Length**: the reverb tail is kept, and trailing silence is trimmed to ~0.25 s.
- **Batch export** ("Export all") renders every loaded track with the current settings into a folder you pick. Duplicate names get a number appended.
- File names: `<song> (slowed + reverb).mp3`
</details>

<details>
<summary><b>Where your data lives</b></summary>

| What | Where |
|---|---|
| App | `C:\Program Files\Slowed + Reverb\` |
| Saved presets | `%APPDATA%\slowed-reverb-desktop\custom-presets.json` |
| Export format & volume | App local storage in `%APPDATA%\slowed-reverb-desktop\` |
| Link downloads (temporary) | `%TEMP%\sr-yt-*`, deleted when the app closes |

You can back up or share presets by copying `custom-presets.json`.
</details>

<details>
<summary><b>Updates & privacy</b></summary>

- Updates come from this repo's [GitHub Releases](https://github.com/Josheyerr/slowed-reverb-desktop/releases) via `electron-updater` (`latest.yml` + blockmap for smaller downloads). The app checks on launch and every 4 hours, downloads in the background, and only installs when you click **Restart now**.
- **No telemetry, no accounts, no analytics.** Network access is only used for update checks and for links you paste.
- Only one copy of the app runs at a time. Launching it again focuses the existing window.
</details>

<details>
<summary><b>Build from source</b></summary>

Requirements: **Windows**, **Node.js 20+** (developed on 22), Git.

```bash
git clone https://github.com/Josheyerr/slowed-reverb-desktop.git
cd slowed-reverb-desktop
npm install
npm run dev          # run with hot reload
```

| Script | What it does |
|---|---|
| `npm run dev` | Start the app in development mode |
| `npm run build` | Build main, preload and renderer into `out/` |
| `npm run typecheck` | TypeScript check (renderer + main) |
| `npm run dist` | Build a local NSIS installer into `release/` (never uploads) |
| `npm run assets:brand` | Regenerate icons + installer art from `build/logo-source.png` |
| `npm run smoke:dsp` | Quick sanity check of the DSP presets |
| `npm run publish` | Maintainers only: build and publish a GitHub release (requires `CONFIRM_PUBLISH=1`; uploads as a draft and only goes public once every update file is attached) |

Dev builds use a separate profile (`%APPDATA%\slowed-reverb-desktop-dev`), so they never touch your installed app's data.
</details>

<details>
<summary><b>Project structure & stack</b></summary>

**Stack:** Electron 33 · React 18 · TypeScript · Vite (electron-vite) · Zustand · Web Audio API · SoundTouchJS · FFmpeg · yt-dlp · electron-builder (NSIS)

```
src/
├─ main/                 Electron main process
│  ├─ index.ts           window, single-instance lock, IPC
│  ├─ updater.ts         auto-update (GitHub Releases)
│  └─ audio/             FFmpeg decode / MP3 encode, yt-dlp + TikTok download, temp cleanup
├─ preload/              safe bridge between the UI and the main process
├─ renderer/             the UI
│  ├─ index.html         includes the instant boot animation
│  └─ src/
│     ├─ audio/          live engine, offline renderer, SoundTouch mapping, WAV encoder
│     ├─ components/     library, waveform, effects, player bar, settings
│     └─ store/          app state (Zustand)
└─ shared/               DSP graph, presets & limits shared by preview and export
build/                   icons, installer art, NSIS script
scripts/                 release, brand assets, smoke tests
```
</details>

---

## 🤝 Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and use the [issue templates](https://github.com/Josheyerr/slowed-reverb-desktop/issues/new/choose) for bugs and feature requests. Security issues: see [SECURITY.md](.github/SECURITY.md).

## 🙏 Credits

Built on the shoulders of:

- [FFmpeg](https://ffmpeg.org/): audio decoding and MP3 encoding
- [yt-dlp](https://github.com/yt-dlp/yt-dlp): YouTube downloads
- [ssstik.io](https://ssstik.io/): TikTok downloads
- [SoundTouchJS](https://github.com/cutterbl/SoundTouchJS): time-stretch and pitch shift
- [Electron](https://www.electronjs.org/), [React](https://react.dev/), [Zustand](https://github.com/pmndrs/zustand)

Please only remix audio you have the rights to use.

---

<p align="center">
  <sub>Slowed + Reverb · made for late-night listening 🌙 · <a href="LICENSE">MIT</a></sub>
</p>
