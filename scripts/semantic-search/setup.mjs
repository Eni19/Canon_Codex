import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const script = fileURLToPath(new URL('./worker.py', import.meta.url))
const requirements = fileURLToPath(new URL('./requirements.txt', import.meta.url))
const pythonVersion = 'import sys; sys.exit(sys.version_info < (3, 11))'
const pythonDependencies = [
  'from importlib.util import find_spec',
  'import sys',
  'sys.exit(not all(find_spec(name) for name in ("torch", "sentence_transformers", "transformers", "huggingface_hub", "tokenizers")))',
].join('; ')
const timeout = 15 * 60_000
const isWindows = process.platform === 'win32'

class SetupError extends Error {}

function cacheDirectory() {
  const root = isWindows
    ? process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
    : process.platform === 'darwin'
      ? join(homedir(), 'Library', 'Caches')
      : process.env.XDG_CACHE_HOME || join(homedir(), '.cache')
  return join(root, 'canon-codex', 'semantic-search')
}

async function execute(python, args) {
  await run(python, args, { timeout, windowsHide: true })
}

async function ensurePython(python) {
  try {
    await execute(python, ['-c', pythonVersion])
  } catch {
    throw new SetupError('Instale o Python 3.11 ou superior para usar a pesquisa semântica.')
  }
}

async function managedPython(cache) {
  const version = createHash('sha256').update(await readFile(requirements)).digest('hex').slice(0, 16)
  const environment = join(cache, 'venv-' + version)
  const python = join(environment, isWindows ? 'Scripts/python.exe' : 'bin/python')
  const ready = join(environment, '.canon-ready')
  if (await stat(ready).then(() => true, () => false)) {
    try {
      await execute(python, ['-c', pythonDependencies])
      return python
    } catch {
      // An incomplete or moved environment can be repaired on the next attempt.
    }
  }
  const systemPython = isWindows ? 'python' : 'python3'
  await ensurePython(systemPython)
  try {
    await execute(systemPython, ['-m', 'venv', environment])
  } catch {
    throw new SetupError('Não foi possível criar o ambiente Python. Verifique se o módulo venv está instalado.')
  }
  try {
    await execute(python, ['-m', 'pip', 'install', '--disable-pip-version-check', '--quiet', '-r', requirements])
    await execute(python, ['-c', pythonDependencies])
    await writeFile(ready, '')
  } catch {
    throw new SetupError('Não foi possível instalar as dependências Python da pesquisa. Confira a conexão e tente novamente.')
  }
  return python
}

async function setup() {
  const configuredPython = process.env.CANON_SEMANTIC_PYTHON
  const cache = cacheDirectory()
  await mkdir(cache, { recursive: true })
  const lock = new DatabaseSync(join(cache, 'setup.sqlite'), { timeout: timeout * 3 })
  try {
    // O lock do SQLite é liberado pelo sistema mesmo se a preparação for interrompida.
    lock.exec('BEGIN IMMEDIATE')
    const python = configuredPython || await managedPython(cache)
    if (configuredPython) {
      await ensurePython(python)
      try {
        await execute(python, ['-c', pythonDependencies])
      } catch {
        throw new SetupError('O Python em CANON_SEMANTIC_PYTHON está sem as dependências da pesquisa semântica.')
      }
    }
    if (!process.env.CANON_SEMANTIC_MODEL_PATH) {
      try {
        await execute(python, [script, '--check-cache'])
      } catch (error) {
        try {
          const options = error.code === 2 ? ['--force-download'] : []
          await execute(python, [script, '--download', ...options])
        } catch {
          throw new SetupError('Não foi possível preparar o modelo local. Confira a conexão e tente novamente.')
        }
      }
    }
    return python
  } finally {
    lock.close()
  }
}

const json = process.argv.includes('--json')
try {
  const python = await setup()
  console.log(json ? JSON.stringify({ python }) : 'Pesquisa semântica preparada. Python: ' + python)
} catch (error) {
  const message = error instanceof SetupError ? error.message : 'Não foi possível preparar o ambiente local da pesquisa semântica.'
  if (json) console.log(JSON.stringify({ error: message }))
  else console.error(message)
  process.exitCode = 1
}
