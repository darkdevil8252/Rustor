import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const devUrl = 'http://localhost:1420/'

async function isRustorDevServerRunning() {
  try {
    const response = await fetch(devUrl, { signal: AbortSignal.timeout(1000) })
    if (!response.ok) return false
    const html = await response.text()
    return html.includes('/src/main.tsx')
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') return false
    if (error instanceof TypeError && ['ECONNREFUSED', 'ECONNRESET'].includes(error.cause?.code)) {
      return false
    }

    throw error
  }
}

if (await isRustorDevServerRunning()) {
  console.log(`Reusing Rustor dev server at ${devUrl}`)
} else {
  const viteCli = resolve(projectRoot, 'node_modules/vite/bin/vite.js')
  const vite = spawn(process.execPath, [viteCli, '--host', 'localhost'], {
    cwd: projectRoot,
    stdio: 'inherit',
    windowsHide: true,
  })

  vite.on('error', error => {
    console.error('Failed to start Vite:', error)
    process.exitCode = 1
  })
  vite.on('exit', (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0)
  })

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => vite.kill(signal))
  }
}
