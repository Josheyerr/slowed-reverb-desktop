import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioEngine } from './audio/AudioEngine'
import { decodeAudioFlexible, extractPeaks } from './audio/decode'
import { renderToWav } from './audio/OfflineRenderer'
import { useAppStore, type LibraryTrack } from './store/appStore'
import { LibraryPanel, basename, stripExt } from './components/library/LibraryPanel'
import { EffectsPanel } from './components/effects/EffectsPanel'
import { WaveformPanel } from './components/waveform/WaveformPanel'
import { PlayerBar } from './components/layout/PlayerBar'
import { SettingsPanel } from './components/ui/SettingsPanel'
import { ToastProvider, useToast } from './components/ui/Toast'
import { Icon } from './components/ui/Icon'
import { isLikelyAudioPath } from '@shared/audioFormats'
import type { UpdateState } from '@shared/update'
import logo from './assets/logo.png'
import { hideBootSplash } from './bootSplash'

const IDLE_UPDATE: UpdateState = {
  status: 'idle',
  version: null,
  progress: null,
  error: null
}

const api = () => (typeof window !== 'undefined' ? window.electronAPI : undefined)

/** Windows-safe file name. */
const safeName = (name: string): string =>
  name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '').slice(0, 150) || 'track'

const errorText = (err: unknown): string => {
  const raw = err instanceof Error ? err.message : String(err)
  return raw
    .replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '')
    .split('\n')[0]
    .slice(0, 140)
}

function AppShell() {
  const engineRef = useRef<AudioEngine | null>(null)
  const buffersRef = useRef<Map<string, AudioBuffer>>(new Map())
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)
  const [duration, setDuration] = useState(0)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [appVersion, setAppVersion] = useState('')
  const [updateState, setUpdateState] = useState<UpdateState>(IDLE_UPDATE)
  const [dragDepth, setDragDepth] = useState(0)
  const { pushToast } = useToast()

  const settings = useAppStore((s) => s.settings)
  const abBypass = useAppStore((s) => s.abBypass)
  const activeTrackId = useAppStore((s) => s.activeTrackId)
  const volume = useAppStore((s) => s.volume)
  const tracks = useAppStore((s) => s.tracks)
  const exporting = useAppStore((s) => Boolean(s.exportProgress?.active))
  const activeReadyKey = useAppStore((s) => {
    const t = s.tracks.find((x) => x.id === s.activeTrackId)
    if (!t || t.loading || t.error || t.duration <= 0) return null
    return t.id
  })

  const { addTracks, updateTrack, setPlaying, setCurrentTime, setExportProgress, setCustomPresets, setAbBypass } =
    useAppStore.getState()

  const updateReady = updateState.status === 'downloaded'

  const restartToUpdate = useCallback(() => {
    void api()?.quitAndInstall()
  }, [])

  // ── Engine lifecycle ────────────────────────────────────────────────
  useEffect(() => {
    const engine = new AudioEngine(useAppStore.getState().settings)
    engineRef.current = engine
    engine.setVolume(useAppStore.getState().volume)
    engine.onEnded(() => {
      setPlaying(false)
      setCurrentTime(engine.duration)
    })
    engine
      .initGraph()
      .then(() => {
        if (!engine.isDisposed) setAnalyser(engine.analyserNode)
      })
      .catch((err) => console.error('Audio init failed', err))
      .finally(hideBootSplash)

    return () => {
      engine.onEnded(null)
      void engine.dispose()
      if (engineRef.current === engine) engineRef.current = null
    }
  }, [setCurrentTime, setPlaying])

  // ── App-level data (presets, version, updates) ──────────────────────
  useEffect(() => {
    const electron = api()
    if (!electron) return
    void electron.loadPresets().then((presets) => {
      if (Array.isArray(presets)) setCustomPresets(presets)
    })
    void electron.getAppVersion().then((v) => v && setAppVersion(v))
    void electron.getUpdateState().then((s) => s && setUpdateState(s))
    return electron.onUpdateState((s) => setUpdateState(s))
  }, [setCustomPresets])

  useEffect(() => {
    if (updateState.status !== 'downloaded') return
    pushToast({
      id: 'update-ready',
      message: `Update${updateState.version ? ` v${updateState.version}` : ''} is ready`,
      actionLabel: 'Restart now',
      onAction: restartToUpdate,
      tone: 'accent',
      sticky: true
    })
  }, [updateState.status, updateState.version, pushToast, restartToUpdate])

  // ── Keep engine in sync with settings ───────────────────────────────
  useEffect(() => {
    engineRef.current?.updateSettings(settings, abBypass)
  }, [settings, abBypass])

  useEffect(() => {
    engineRef.current?.setVolume(volume)
  }, [volume])

  // Push the playhead to the store ~15×/s (the waveform reads it every frame).
  useEffect(() => {
    let raf = 0
    let last = -1
    const tick = () => {
      const engine = engineRef.current
      if (engine?.isPlaying) {
        const t = engine.currentTime
        if (Math.abs(t - last) >= 0.066) {
          last = t
          setCurrentTime(t)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [setCurrentTime])

  const getTime = useCallback(() => {
    const engine = engineRef.current
    return engine ? engine.currentTime : 0
  }, [])

  // Load the selected track into the engine.
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    if (!activeReadyKey) {
      engine.unload()
      setDuration(0)
      setPlaying(false)
      setCurrentTime(0)
      return
    }
    const buffer = buffersRef.current.get(activeReadyKey)
    if (!buffer) return
    let cancelled = false
    void engine.loadBuffer(buffer).then(() => {
      if (cancelled) return
      setDuration(buffer.duration)
      setCurrentTime(0)
      setPlaying(false)
    })
    return () => {
      cancelled = true
    }
  }, [activeReadyKey, setCurrentTime, setPlaying])

  // Drop decoded audio for tracks that were removed.
  useEffect(() => {
    const ids = new Set(tracks.map((t) => t.id))
    for (const id of Array.from(buffersRef.current.keys())) {
      if (!ids.has(id)) buffersRef.current.delete(id)
    }
  }, [tracks])

  // ── Import ──────────────────────────────────────────────────────────
  const importPaths = useCallback(
    async (paths: string[], source: LibraryTrack['source'] = 'file') => {
      const engine = engineRef.current
      if (!engine || !paths.length) return

      const newTracks: LibraryTrack[] = paths.map((path) => ({
        id: crypto.randomUUID(),
        path,
        name: path.startsWith('blob:')
          ? decodeURIComponent(path.split('#').pop() || 'audio')
          : basename(path),
        peaks: null,
        duration: 0,
        loading: true,
        source
      }))
      addTracks(newTracks)
      // Jump to the new track so the user sees it load — unless they're listening.
      if (!useAppStore.getState().isPlaying) {
        useAppStore.getState().setActiveTrack(newTracks[0].id)
      }

      for (const track of newTracks) {
        try {
          let arrayBuffer: ArrayBuffer | undefined
          const isBlob = track.path.startsWith('blob:')
          if (isBlob) {
            const res = await fetch(track.path.split('#')[0])
            arrayBuffer = await res.arrayBuffer()
          }
          const buffer = await decodeAudioFlexible(engine.context, {
            arrayBuffer,
            filePath: isBlob ? undefined : track.path,
            displayName: track.name
          })
          // Track may have been removed while decoding.
          if (!useAppStore.getState().tracks.some((t) => t.id === track.id)) continue
          buffersRef.current.set(track.id, buffer)
          updateTrack(track.id, {
            loading: false,
            duration: buffer.duration,
            peaks: extractPeaks(buffer, 1200)
          })
        } catch (err) {
          console.error(err)
          updateTrack(track.id, { loading: false, error: errorText(err) || 'unsupported file' })
        }
      }
    },
    [addTracks, updateTrack]
  )

  const onBrowse = useCallback(async () => {
    const electron = api()
    if (electron) {
      const paths = await electron.openAudioFiles()
      if (paths.length) await importPaths(paths)
      return
    }
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.accept = 'audio/*,video/*'
    input.onchange = () => {
      const files = Array.from(input.files || [])
      void importPaths(files.map((f) => `${URL.createObjectURL(f)}#${f.name}`))
    }
    input.click()
  }, [importPaths])

  const onImportUrl = useCallback(
    async (url: string) => {
      const electron = api()
      if (!electron) return
      const { filePath } = await electron.importFromUrl(url)
      await importPaths([filePath], 'link')
    },
    [importPaths]
  )

  const importDropped = useCallback(
    async (fileList: FileList) => {
      const files = Array.from(fileList)
      const preferred = files.filter((f) => isLikelyAudioPath(f.name))
      const chosen = preferred.length ? preferred : files
      if (!chosen.length) return
      const electron = api()
      const paths: string[] = []
      for (const f of chosen) {
        const p = electron?.getPathForFile(f)
        paths.push(p ? p : `${URL.createObjectURL(f)}#${f.name}`)
      }
      await importPaths(paths)
    },
    [importPaths]
  )

  // ── Transport ───────────────────────────────────────────────────────
  const onPlayPause = useCallback(async () => {
    const engine = engineRef.current
    if (!engine || !engine.buffer) return
    if (engine.isPlaying) {
      engine.pause()
      setPlaying(false)
      setCurrentTime(engine.currentTime)
      return
    }
    await engine.play()
    setPlaying(engine.isPlaying)
    setCurrentTime(engine.currentTime)
  }, [setCurrentTime, setPlaying])

  const onSeek = useCallback(
    (t: number) => {
      const engine = engineRef.current
      if (!engine || !engine.buffer) return
      void engine.seek(t)
      setCurrentTime(Math.max(0, Math.min(t, engine.duration)))
    },
    [setCurrentTime]
  )

  // ── Export ──────────────────────────────────────────────────────────
  const writeOutput = async (wav: ArrayBuffer, outPath: string, format: 'wav' | 'mp3') => {
    const electron = api()!
    if (format === 'mp3') await electron.writeMp3(wav, outPath)
    else await electron.writeFile(outPath, wav)
  }

  const onExport = useCallback(async () => {
    const state = useAppStore.getState()
    if (state.exportProgress?.active) return
    const track = state.tracks.find((t) => t.id === state.activeTrackId)
    const buffer = track && buffersRef.current.get(track.id)
    if (!track || !buffer) return
    const format = state.exportFormat
    const electron = api()
    const defaultName = `${safeName(stripExt(track.name))} (slowed + reverb).${format}`

    let outPath: string | null = null
    if (electron) {
      outPath = await electron.saveAudioFile(defaultName, format)
      if (!outPath) return
      if (!outPath.toLowerCase().endsWith(`.${format}`)) outPath += `.${format}`
    }

    setExportProgress({ active: true, label: 'Applying speed & pitch…', progress: 0.02 })
    try {
      const wav = await renderToWav(buffer, state.settings, (p) => {
        const label =
          p.phase === 'stretching'
            ? 'Applying speed & pitch…'
            : p.phase === 'processing'
              ? 'Adding reverb & EQ…'
              : 'Encoding…'
        setExportProgress({ active: true, label, progress: Math.min(0.95, p.progress) })
      })
      if (electron && outPath) {
        setExportProgress({ active: true, label: format === 'mp3' ? 'Encoding MP3…' : 'Saving…', progress: 0.96 })
        await writeOutput(wav, outPath, format)
        pushToast({ message: `Saved ${basename(outPath)}`, tone: 'accent' })
      } else {
        const blob = new Blob([wav], { type: 'audio/wav' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = defaultName.replace(/\.mp3$/, '.wav')
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      }
    } catch (err) {
      console.error(err)
      pushToast({ message: `Export failed: ${errorText(err)}`, tone: 'danger' })
    } finally {
      setExportProgress(null)
    }
  }, [pushToast, setExportProgress])

  const onBatch = useCallback(async () => {
    const electron = api()
    const state = useAppStore.getState()
    if (!electron || state.exportProgress?.active) return
    const ready = state.tracks.filter((t) => buffersRef.current.has(t.id))
    if (!ready.length) return
    const dir = await electron.openDirectory()
    if (!dir) return

    const format = state.exportFormat
    const settingsSnapshot = state.settings
    const used = new Set<string>()
    let ok = 0
    const failed: string[] = []

    for (let i = 0; i < ready.length; i++) {
      const track = ready[i]
      const buffer = buffersRef.current.get(track.id)
      if (!buffer) continue
      const label = `Exporting ${i + 1} of ${ready.length}…`
      setExportProgress({ active: true, label, progress: i / ready.length })
      try {
        const wav = await renderToWav(buffer, settingsSnapshot, (p) =>
          setExportProgress({ active: true, label, progress: (i + p.progress * 0.95) / ready.length })
        )
        let base = `${safeName(stripExt(track.name))} (slowed + reverb)`
        let n = 2
        while (used.has(base.toLowerCase())) base = `${safeName(stripExt(track.name))} (slowed + reverb) ${n++}`
        used.add(base.toLowerCase())
        const sep = dir.includes('\\') ? '\\' : '/'
        await writeOutput(wav, `${dir.replace(/[\\/]+$/, '')}${sep}${base}.${format}`, format)
        ok++
      } catch (err) {
        console.error(err)
        failed.push(stripExt(track.name))
      }
    }
    setExportProgress(null)
    pushToast({
      message: failed.length
        ? `Exported ${ok} of ${ready.length}. Failed: ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''}`
        : `Exported ${ok} file${ok === 1 ? '' : 's'}`,
      tone: failed.length ? 'danger' : 'accent'
    })
  }, [pushToast, setExportProgress])

  // ── Keyboard shortcuts ──────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      if (typing) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault()
        void onBrowse()
      } else if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault()
        void onExport()
      } else if (mod || e.altKey) {
        return
      } else if (e.code === 'Space') {
        e.preventDefault()
        // Don't let a focused button also "click" on key-up (double toggle).
        if (target && target !== document.body) target.blur()
        void onPlayPause()
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const engine = engineRef.current
        if (!engine?.buffer) return
        e.preventDefault()
        onSeek(engine.currentTime + (e.key === 'ArrowRight' ? 5 : -5))
      } else if (e.key === 'Home') {
        e.preventDefault()
        onSeek(0)
      } else if (e.key.toLowerCase() === 'b') {
        setAbBypass(!useAppStore.getState().abBypass)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBrowse, onExport, onPlayPause, onSeek, setAbBypass])

  // ── Drag & drop anywhere ────────────────────────────────────────────
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes('Files')

  const activeTrack = tracks.find((t) => t.id === activeTrackId)
  const canExport = Boolean(activeTrack && buffersRef.current.has(activeTrack.id)) && !exporting

  return (
    <div
      className="app"
      onDragEnter={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        setDragDepth((d) => d + 1)
      }}
      onDragOver={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }}
      onDragLeave={(e) => {
        if (!hasFiles(e)) return
        setDragDepth((d) => Math.max(0, d - 1))
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragDepth(0)
        if (e.dataTransfer.files.length) void importDropped(e.dataTransfer.files)
      }}
    >
      <header className="titlebar">
        <div className="titlebar__brand">
          <img src={logo} alt="" />
          <span>
            Slowed <em>+ Reverb</em>
          </span>
        </div>
        <div className="titlebar__spacer" />
        <button
          type="button"
          className="titlebar__btn"
          title="About, updates & shortcuts"
          aria-label="About, updates and shortcuts"
          onClick={() => setSettingsOpen(true)}
        >
          <Icon name="gear" size={16} />
          {updateReady ? <span className="titlebar__dot" /> : null}
        </button>
      </header>

      <main className="workspace">
        <LibraryPanel onBrowse={() => void onBrowse()} onImportUrl={onImportUrl} hasDesktop={Boolean(api())} />
        <WaveformPanel
          analyser={analyser}
          duration={duration}
          getTime={getTime}
          onSeek={onSeek}
          onBrowse={() => void onBrowse()}
        />
        <EffectsPanel
          onExport={() => void onExport()}
          onBatch={() => void onBatch()}
          canExport={canExport}
          canBatch={tracks.some((t) => !t.loading && !t.error) && Boolean(api())}
        />
      </main>

      <PlayerBar
        duration={duration}
        onPlayPause={() => void onPlayPause()}
        onRestart={() => onSeek(0)}
        onSeek={onSeek}
      />

      {dragDepth > 0 ? (
        <div className="drop-overlay" aria-hidden>
          <div className="drop-overlay__card">
            <Icon name="plus" size={28} />
            <strong>Drop to add to your library</strong>
            <span>Audio or video files</span>
          </div>
        </div>
      ) : null}

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        version={appVersion || '—'}
        updateState={updateState}
        onCheckUpdates={() => {
          void api()
            ?.checkForUpdates()
            .then((res) => {
              if (!res?.ok && res?.reason === 'dev') {
                pushToast({ message: 'Updates are only checked in the installed app.' })
              } else if (!res?.ok && res?.reason) {
                pushToast({ message: `Update check failed: ${res.reason}`, tone: 'danger' })
              }
            })
        }}
        onRestart={restartToUpdate}
      />
    </div>
  )
}

export function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  )
}
