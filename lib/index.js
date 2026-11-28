/**
 * dsh-session-tree host half.
 *
 * The tree itself is a browser-side sidebar enhancement, but its *data* must
 * outlive site-data cleanup and ports: this half owns a small JSON file under
 * the DSH home and exposes it to the browser over the generic authenticated
 * Connection RPC channel (`/session-tree`).
 *
 * No file is read while the plugin loads; the first `load` call decides
 * whether the browser should hydrate from disk or migrate its existing
 * `localStorage` tree.
 *
 * @module dsh-session-groups
 */

import { copyFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Stable Cordis plugin name. */
export const name = 'session-tree'

/** The shared HTTP server supplies the persistence route. */
export const inject = ['webServer']

const CHANNEL = '/session-tree'
const FORMAT = 'dsh-session-tree'
const STATE_VERSION = 1
const MAX_STATE_BYTES = 4 * 1024 * 1024
const MAX_WORKSPACES = 2000
const MAX_GROUPS = 10000

let writeChain = Promise.resolve()

/** Serialize file operations so two browser tabs cannot interleave writes. */
function serialize(task) {
  const run = writeChain.then(task, task)
  writeChain = run.catch(() => {})
  return run
}

/** Resolve the same DSH home the rest of the harness uses. */
function resolveDshHome() {
  const configured = String(process.env.DSH_HOME || '').trim()
  if (configured) {
    if (configured === '~') return homedir()
    if (configured.startsWith('~/') || configured.startsWith('~\\')) {
      return join(homedir(), configured.slice(2))
    }
    return configured
  }
  return join(homedir(), '.dsh')
}

function stateFile() {
  return join(resolveDshHome(), 'storages', 'dsh-session-tree', 'state.json')
}

function backupFile() {
  return stateFile() + '.bak'
}

/**
 * Structural validation only: the browser sanitizes names, parent links and
 * assignments again. This keeps a corrupt or hand-edited file from being
 * written back or served without bound.
 */
function assertState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('state must be an object')
  }
  if (value.version !== STATE_VERSION) {
    throw new Error('unsupported state version')
  }
  if (value.revision !== undefined && (!Number.isFinite(value.revision) || value.revision < 0)) {
    throw new Error('invalid state revision')
  }
  const workspaces = value.workspaces
  if (!workspaces || typeof workspaces !== 'object' || Array.isArray(workspaces)) {
    throw new Error('state.workspaces must be an object')
  }
  const ids = Object.keys(workspaces)
  if (ids.length > MAX_WORKSPACES) throw new Error('too many workspaces')
  let groups = 0
  for (const id of ids) {
    const workspace = workspaces[id]
    if (!workspace || typeof workspace !== 'object' || Array.isArray(workspace)) {
      throw new Error('invalid workspace entry')
    }
    if (workspace.groups !== undefined && !Array.isArray(workspace.groups)) {
      throw new Error('invalid workspace groups')
    }
    if (
      workspace.assignments !== undefined &&
      (!workspace.assignments || typeof workspace.assignments !== 'object' || Array.isArray(workspace.assignments))
    ) {
      throw new Error('invalid workspace assignments')
    }
    groups += Array.isArray(workspace.groups) ? workspace.groups.length : 0
  }
  if (groups > MAX_GROUPS) throw new Error('too many groups')
}

async function readDocument(path) {
  // Check the size before reading: a corrupt or hand-made giant file must not
  // be loaded into memory just to be rejected afterwards.
  const info = await stat(path)
  if (info.size > MAX_STATE_BYTES) throw new Error('state file is too large')
  const raw = await readFile(path, 'utf8')
  if (Buffer.byteLength(raw, 'utf8') > MAX_STATE_BYTES) throw new Error('state file is too large')
  const parsed = JSON.parse(raw)
  if (!parsed || parsed.format !== FORMAT || parsed.version !== STATE_VERSION) {
    throw new Error('unsupported state file')
  }
  assertState(parsed.state)
  return {
    state: parsed.state,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
  }
}

async function loadStored() {
  try {
    return await readDocument(stateFile())
  } catch (error) {
    if (error && error.code === 'ENOENT') return { state: null, updatedAt: null }
    console.warn('[dsh-session-tree] could not read host state, trying backup', error)
    try {
      const backup = await readDocument(backupFile())
      console.warn('[dsh-session-tree] recovered host state from backup')
      return backup
    } catch {
      return { state: null, updatedAt: null }
    }
  }
}

async function saveStored(state) {
  assertState(state)
  const file = stateFile()
  const updatedAt = new Date().toISOString()
  const body = JSON.stringify({ format: FORMAT, version: STATE_VERSION, updatedAt, state }, null, 2)
  if (Buffer.byteLength(body, 'utf8') > MAX_STATE_BYTES) throw new Error('state is too large to save')

  await mkdir(dirname(file), { recursive: true })
  try {
    // Only rotate a readable previous document; a corrupt main file must not
    // replace the last good backup.
    await readDocument(file)
    await copyFile(file, backupFile())
  } catch (error) {
    if (!error || error.code !== 'ENOENT') {
      console.warn('[dsh-session-tree] skipped host state backup', error)
    }
  }

  const temporary = file + '.' + process.pid + '.' + Date.now().toString(36) + '.tmp'
  await writeFile(temporary, body, 'utf8')
  await rename(temporary, file)
  return updatedAt
}

function failure(code, message, details) {
  return { ok: false, error: { code, message, details: details ?? {} } }
}

const MAX_REQUEST_BYTES = MAX_STATE_BYTES + 64 * 1024

/** Whether the Host connection service accepts this request as authenticated. */
function authorized(req, connection) {
  if (connection && typeof connection.requestRejection === 'function') {
    try {
      return connection.requestRejection(req) === undefined
    } catch {
      return false
    }
  }
  // No Connection service (for example a non-Web combo): only loopback may
  // read or replace local group data.
  const address = (req.socket && req.socket.remoteAddress) || ''
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

/** Read a bounded request body as UTF-8. */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let settled = false
    const fail = (error) => {
      if (settled) return
      settled = true
      reject(error)
    }
    req.on('data', (chunk) => {
      if (settled) return
      total += chunk.length
      if (total > MAX_REQUEST_BYTES) {
        fail(Object.assign(new Error('request is too large'), { code: 'request-too-large' }))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (settled) return
      settled = true
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', fail)
    req.on('aborted', () => fail(new Error('request aborted')))
  })
}

/** Write one JSON response without leaking connection-level details. */
function sendJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body, 'utf8'),
  })
  res.end(body)
}

async function handleRpc(req, res, connection) {
  if (req.method !== 'POST') {
    res.writeHead(405, { allow: 'POST', 'cache-control': 'no-store' })
    res.end()
    return
  }
  if (!authorized(req, connection)) {
    res.writeHead(401, { 'cache-control': 'no-store' })
    res.end('unauthorized')
    return
  }
  const contentType = String(req.headers['content-type'] || '')
    .split(';', 1)[0]
    .trim()
    .toLowerCase()
  if (contentType !== 'application/json') {
    res.writeHead(415, { 'cache-control': 'no-store' })
    res.end('content type must be application/json')
    return
  }

  let envelope
  try {
    envelope = JSON.parse(await readBody(req))
  } catch (error) {
    if (error && error.code === 'request-too-large') {
      res.writeHead(413, { 'cache-control': 'no-store' })
      res.end('request is too large')
      return
    }
    res.writeHead(400, { 'cache-control': 'no-store' })
    res.end('body is not JSON')
    return
  }
  if (
    !envelope ||
    typeof envelope !== 'object' ||
    envelope.type !== 'client-request' ||
    typeof envelope.rpcId !== 'string' ||
    typeof envelope.method !== 'string'
  ) {
    res.writeHead(400, { 'cache-control': 'no-store' })
    res.end('invalid request envelope')
    return
  }

  let result
  if (envelope.method === 'load') {
    try {
      const stored = await serialize(loadStored)
      result = { ok: true, value: stored }
    } catch (error) {
      console.warn('[dsh-session-tree] host load failed', error)
      result = failure('session-tree/load-failed', 'could not read saved groups')
    }
  } else if (envelope.method === 'save') {
    const payload = envelope.payload && typeof envelope.payload === 'object' ? envelope.payload : {}
    const state = payload.state
    const expected = payload.expectedRevision
    try {
      assertState(state)
      if (expected !== undefined && (!Number.isFinite(expected) || expected < 0)) {
        throw new Error('invalid expected revision')
      }
      const savedAt = await serialize(async () => {
        // Compare-and-swap: an edit based on an older revision must not
        // overwrite a newer file written by another window. Absent
        // `expectedRevision` keeps the old unconditional behavior.
        const stored = await loadStored()
        const serverRevision =
          stored.state && Number.isFinite(stored.state.revision) ? stored.state.revision : 0
        if (expected !== undefined && expected < serverRevision) {
          const error = new Error('stale revision')
          error.code = 'stale-revision'
          error.serverRevision = serverRevision
          throw error
        }
        return saveStored(state)
      })
      result = { ok: true, value: { savedAt } }
    } catch (error) {
      if (error && error.code === 'stale-revision') {
        result = failure(
          'session-tree/stale-revision',
          'groups were changed by another window',
          { serverRevision: error.serverRevision },
        )
      } else {
        console.warn('[dsh-session-tree] host save failed', error)
        result = failure('session-tree/save-failed', 'could not save groups')
      }
    }
  } else {
    result = failure('session-tree/not-found', 'unknown endpoint ' + JSON.stringify(String(envelope.method)))
  }
  sendJson(res, 200, { type: 'server-response', rpcId: envelope.rpcId, result })
}

function installRoute(scope, webServer) {
  const dispose = webServer.register({
    kind: 'prefix',
    path: CHANNEL,
    handler: (req, res) => {
      let connection
      try {
        connection = typeof scope.get === 'function' ? scope.get('connection') : scope.connection
      } catch {
        connection = undefined
      }
      void handleRpc(req, res, connection).catch((error) => {
        console.warn('[dsh-session-tree] host route failed', error)
        if (!res.headersSent) {
          res.writeHead(500, { 'cache-control': 'no-store' })
          res.end('internal error')
        } else {
          res.end()
        }
      })
    },
  })
  return dispose
}

/** Mount the host half. */
export function apply(ctx) {
  try {
    const webServer = ctx.webServer || (typeof ctx.get === 'function' ? ctx.get('webServer') : undefined)
    if (!webServer || typeof webServer.register !== 'function') {
      console.warn('[dsh-session-tree] web server is unavailable; host persistence is off')
      return
    }
    let dispose
    try {
      dispose = installRoute(ctx, webServer)
    } catch (error) {
      const message = String((error && error.message) || error)
      if (/duplicate/i.test(message)) {
        // A hot reload can call apply again before the previous instance was
        // disposed. The prefix route is already mounted by that instance, so
        // keep using it instead of silently losing persistence.
        console.warn('[dsh-session-tree] host route already registered; reusing the mounted route', message)
        return
      }
      console.error('[dsh-session-tree] could not register host route; host persistence is off', error)
      return
    }
    ctx.effect(
      () => () => {
        try {
          if (typeof dispose === 'function') dispose()
        } catch {
          /* ignore */
        }
      },
      'session-tree: host persistence route',
    )
  } catch (error) {
    console.error('[dsh-session-tree] host route setup failed', error)
  }
}
