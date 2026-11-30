import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron'
import { join } from 'path'
import { readFile, writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { AUDIO_EXTENSIONS_UNIQUE } from '../shared/audioFormats'
import {
  decodeBufferToWavBuffer,
  decodeFileToWavBuffer,
  encodeWavToMp3File
} from './audio/ffmpegDecode'
import { downloadMediaAudio } from './audio/youtubeDownload'
import { cleanupDownloadTempsSync } from './audio/tempDownloads'
import { initAutoUpdater, registerUpdaterIpc } from './updater'

const PRESETS_FILE = 'custom-presets.json'

const isDev = !app.isPackaged

// Keep dev runs from sharing (and locking) the installed app's profile/cache.
if (isDev) {
  app.setPath('userData', `${app.getPath('userData')}-dev`)
}

let mainWindow: BrowserWindow | null = null

/**
 * Only one copy of the app may run. Without this, a second launch (or the
 * relaunch after an auto-update) starts another process that fights over the
 * same Chromium cache folder and its window can fail to appear — which is
 * what made the app need several clicks to open.
 */
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      if (app.isReady()) mainWindow = createWindow()
      return
    }
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 980,
    minHeight: 640,
    show: false,
    backgroundColor: '#0b0a10',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0b0a10',
      symbolColor: '#cfcbe0',
      height: 40
    },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  let shown = false
  const reveal = (): void => {
    if (shown || win.isDestroyed()) return
    shown = true
    win.show()
  }
  win.once('ready-to-show', reveal)
  // Never leave an invisible window behind if the first paint is slow or the
  // renderer stalls — show it anyway after a short grace period.
  setTimeout(reveal, 2500)

  win.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error(`Renderer failed to load (${code}): ${desc}`)
    reveal()
  })

  win.webContents.on('render-process-gone', (_e, details) => {
    console.error('Renderer process gone:', details.reason)
    if (details.reason !== 'clean-exit' && !win.isDestroyed()) {
      win.webContents.reload()
    }
  })

  win.webContents.setWindowOpenHandler((details) => {
    if (/^https?:\/\//i.test(details.url)) void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Block in-app navigation (e.g. dropping a file onto the window outside the drop zone).
  win.webContents.on('will-navigate', (e, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    if (devUrl && url.startsWith(devUrl)) return
    e.preventDefault()
  })

  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null
  })

  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

function presetsPath(): string {
  return join(app.getPath('userData'), PRESETS_FILE)
}

function registerIpc(): void {
  ipcMain.handle('dialog:openAudioFiles', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Import audio',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Audio & video', extensions: AUDIO_EXTENSIONS_UNIQUE },
        { name: 'All Files', extensions: ['*'] }
      ]
    })
    if (result.canceled) return []
    return result.filePaths
  })

  ipcMain.handle('dialog:openDirectory', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Choose export folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })

  ipcMain.handle(
    'dialog:saveAudioFile',
    async (_e, defaultName: string, format: 'wav' | 'mp3' = 'wav') => {
      const filters =
        format === 'mp3'
          ? [{ name: 'MP3', extensions: ['mp3'] }]
          : [{ name: 'WAV', extensions: ['wav'] }]
      const result = await dialog.showSaveDialog({
        title: 'Export processed audio',
        defaultPath: join(app.getPath('downloads'), defaultName),
        filters
      })
      if (result.canceled || !result.filePath) return null
      return result.filePath
    }
  )

  ipcMain.handle('fs:readFile', async (_e, filePath: string) => {
    const buf = await readFile(filePath)
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  })

  ipcMain.handle(
    'fs:writeFile',
    async (_e, filePath: string, data: ArrayBuffer) => {
      await writeFile(filePath, Buffer.from(data))
      return true
    }
  )

  ipcMain.handle('audio:decodeToWav', async (_e, filePath: string) => {
    return decodeFileToWavBuffer(filePath)
  })

  ipcMain.handle(
    'audio:decodeBufferToWav',
    async (_e, data: ArrayBuffer, suggestedExt?: string) => {
      return decodeBufferToWavBuffer(data, suggestedExt || 'bin')
    }
  )

  ipcMain.handle(
    'audio:writeMp3',
    async (_e, wavData: ArrayBuffer, outPath: string) => {
      await encodeWavToMp3File(wavData, outPath)
      return true
    }
  )

  ipcMain.handle('youtube:importFromUrl', async (_e, url: string) => {
    return downloadMediaAudio(url)
  })

  ipcMain.handle('presets:load', async () => {
    const path = presetsPath()
    if (!existsSync(path)) return []
    try {
      const raw = await readFile(path, 'utf-8')
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  })

  ipcMain.handle('presets:save', async (_e, presets: unknown) => {
    const dir = app.getPath('userData')
    if (!existsSync(dir)) await mkdir(dir, { recursive: true })
    await writeFile(presetsPath(), JSON.stringify(presets, null, 2), 'utf-8')
    return true
  })

  ipcMain.handle('app:getPath', (_e, name: string) => {
    return app.getPath(name as 'userData' | 'downloads' | 'desktop')
  })

  registerUpdaterIpc()
}

if (gotLock) {
  app.whenReady().then(() => {
    registerIpc()
    mainWindow = createWindow()
    initAutoUpdater()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('will-quit', () => {
    cleanupDownloadTempsSync()
  })
}
