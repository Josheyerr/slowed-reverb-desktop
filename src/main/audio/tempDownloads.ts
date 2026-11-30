import { existsSync, readdirSync, rmSync, statSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

export const DOWNLOAD_TEMP_PREFIX = 'sr-yt-'

const registered = new Set<string>()

export const registerDownloadTempDir = (dir: string): void => {
  registered.add(dir)
}

const removeDir = (dir: string): void => {
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    // Best-effort: file may be locked or already gone
  }
  registered.delete(dir)
}

/**
 * Delete YouTube/TikTok download temps created this session and any
 * leftover `sr-yt-*` folders under the OS temp directory.
 */
export const cleanupDownloadTempsSync = (): void => {
  for (const dir of Array.from(registered)) {
    removeDir(dir)
  }

  const root = tmpdir()
  let entries: string[] = []
  try {
    entries = readdirSync(root)
  } catch {
    return
  }

  for (const name of entries) {
    if (!name.startsWith(DOWNLOAD_TEMP_PREFIX)) continue
    const full = join(root, name)
    try {
      if (!existsSync(full) || !statSync(full).isDirectory()) continue
    } catch {
      continue
    }
    removeDir(full)
  }
}
