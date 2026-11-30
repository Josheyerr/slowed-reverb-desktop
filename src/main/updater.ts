import { app, BrowserWindow, ipcMain } from 'electron'
import { autoUpdater, type UpdateInfo, type ProgressInfo } from 'electron-updater'
import type { UpdateState, UpdateStatus } from '../shared/update'

export type { UpdateState, UpdateStatus }

declare const __UPDATE_FEED_TOKEN__: string
declare const __UPDATE_OWNER__: string
declare const __UPDATE_REPO__: string

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000
const INITIAL_DELAY_MS = 4_000

let state: UpdateState = {
  status: 'idle',
  version: null,
  progress: null,
  error: null
}

let checkTimer: ReturnType<typeof setInterval> | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
const RETRY_DELAY_MS = 3 * 60 * 1000

/** Turn electron-updater's multi-line HTTP dumps into one readable sentence. */
export function friendlyUpdateError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '')
  if (/latest\.yml/i.test(raw) && /404/.test(raw)) {
    return 'A new release is still being uploaded — try again in a few minutes.'
  }
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ERR_INTERNET_DISCONNECTED|net::/i.test(raw)) {
    return "Couldn't reach GitHub — check your internet connection."
  }
  if (/(403|429)|rate limit/i.test(raw)) {
    return 'GitHub is rate-limiting update checks — try again later.'
  }
  const first = raw.split('\n')[0].replace(/\s*HttpError:.*$/, '').trim()
  return first.length > 140 ? `${first.slice(0, 137)}…` : first || 'Update check failed.'
}

function scheduleRetry(): void {
  if (retryTimer || !app.isPackaged) return
  retryTimer = setTimeout(() => {
    retryTimer = null
    void autoUpdater.checkForUpdates().catch(() => undefined)
  }, RETRY_DELAY_MS)
}

function broadcast(channel: string, payload?: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(channel, payload)
  }
}

function setState(partial: Partial<UpdateState>): void {
  state = { ...state, ...partial }
  broadcast('updater:state', state)
}

export function getUpdateState(): UpdateState {
  return state
}

export function registerUpdaterIpc(): void {
  ipcMain.handle('updater:getVersion', () => app.getVersion())
  ipcMain.handle('updater:getState', () => state)
  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) {
      setState({ status: 'not-available', error: null })
      return { ok: false, reason: 'dev' }
    }
    try {
      const result = await autoUpdater.checkForUpdates()
      return { ok: true, updateInfo: result?.updateInfo ?? null }
    } catch (err) {
      const message = friendlyUpdateError(err)
      setState({ status: 'error', error: message })
      scheduleRetry()
      return { ok: false, reason: message }
    }
  })
  ipcMain.handle('updater:quitAndInstall', () => {
    if (state.status !== 'downloaded') return false
    // Let the renderer finish the IPC reply before the app tears down.
    setImmediate(() => autoUpdater.quitAndInstall(false, true))
    return true
  })
}

export function initAutoUpdater(): void {
  if (!app.isPackaged) return

  autoUpdater.autoDownload = true
  // Installing silently on quit runs an elevated (per-machine) installer in the
  // background; reopening the app while it runs gets the new launch killed or
  // blocked. Updates install only when the user clicks "Restart now".
  autoUpdater.autoInstallOnAppQuit = false

  const token =
    (typeof __UPDATE_FEED_TOKEN__ !== 'undefined' && __UPDATE_FEED_TOKEN__) ||
    process.env.UPDATE_FEED_TOKEN ||
    process.env.GH_TOKEN ||
    ''

  const owner =
    (typeof __UPDATE_OWNER__ !== 'undefined' && __UPDATE_OWNER__) ||
    process.env.UPDATE_OWNER ||
    'Josheyerr'
  const repo =
    (typeof __UPDATE_REPO__ !== 'undefined' && __UPDATE_REPO__) ||
    process.env.UPDATE_REPO ||
    'slowed-reverb-desktop'

  // Public GitHub Releases — token is optional (only needed if the repo is private).
  autoUpdater.setFeedURL({
    provider: 'github',
    owner,
    repo,
    private: false,
    ...(token ? { token } : {})
  })

  autoUpdater.on('checking-for-update', () => {
    setState({ status: 'checking', error: null })
  })

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    setState({
      status: 'available',
      version: info.version,
      progress: 0,
      error: null
    })
  })

  autoUpdater.on('update-not-available', () => {
    setState({ status: 'not-available', version: null, progress: null, error: null })
  })

  autoUpdater.on('download-progress', (progress: ProgressInfo) => {
    setState({
      status: 'downloading',
      progress: Math.min(1, (progress.percent ?? 0) / 100),
      error: null
    })
  })

  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    setState({
      status: 'downloaded',
      version: info.version,
      progress: 1,
      error: null
    })
  })

  autoUpdater.on('error', (err: Error) => {
    console.error('Auto-update error:', err)
    setState({ status: 'error', error: friendlyUpdateError(err) })
    scheduleRetry()
  })

  setTimeout(() => {
    void autoUpdater.checkForUpdates().catch(() => undefined)
  }, INITIAL_DELAY_MS)

  checkTimer = setInterval(() => {
    void autoUpdater.checkForUpdates().catch(() => undefined)
  }, CHECK_INTERVAL_MS)

  app.on('will-quit', () => {
    if (retryTimer) clearTimeout(retryTimer)
    if (checkTimer) clearInterval(checkTimer)
  })
}
