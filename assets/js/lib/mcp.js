// Schlanker Client für das Model Context Protocol (Streamable HTTP).
//
// Standard ist die zustandslose Protokollfassung 2026-07-28: kein
// initialize-Handshake, keine Sitzung; jede Anfrage trägt Protokollversion,
// Fähigkeiten und Client-Angaben in params._meta sowie die Header
// MCP-Protocol-Version, Mcp-Method und (bei tools/call) Mcp-Name.
// Meldet ein Server, dass er nur ältere Fassungen kennt, wechselt der Client
// auf den früheren Ablauf mit initialize und Mcp-Session-Id.
// Antworten dürfen als JSON oder als Server-Sent Events kommen.

import { SourceError } from './util.js';

const MODERN = '2026-07-28';
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26'];

/** Antwort im Format text/event-stream in JSON-RPC-Nachrichten zerlegen. */
export function parseSse(text) {
  const messages = [];
  for (const block of String(text).split(/\r?\n\r?\n/)) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).replace(/^ /, ''))
      .join('\n');
    if (!data) continue;
    try { messages.push(JSON.parse(data)); } catch { /* Kommentare oder leere Ereignisse */ }
  }
  return messages;
}

export function createMcpClient(endpoint, { clientInfo = { name: 'quellensuche', version: '1.0' } } = {}) {
  let mode = 'modern';       // 'modern' (2026-07-28) oder 'legacy' (Handshake)
  let legacyVersion = LEGACY[0];
  let sessionId = null;
  let initialized = false;
  let nextId = 1;
  let toolsPromise = null;

  async function post(message, { signal, timeout = 30000 } = {}) {
    const version = mode === 'modern' ? MODERN : legacyVersion;
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': version,
    };
    if (mode === 'modern') {
      headers['Mcp-Method'] = message.method;
      if (message.method === 'tools/call' && message.params?.name) headers['Mcp-Name'] = message.params.name;
    }
    if (sessionId) headers['Mcp-Session-Id'] = sessionId;
    const timeoutSignal = AbortSignal.timeout ? AbortSignal.timeout(timeout) : undefined;
    const combined = signal && timeoutSignal && AbortSignal.any ? AbortSignal.any([signal, timeoutSignal]) : (signal || timeoutSignal);

    let response;
    try {
      response = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(message), signal: combined });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new SourceError(error.name === 'TimeoutError'
        ? 'Der MCP-Server hat nicht rechtzeitig geantwortet.'
        : 'Der Proxy oder der MCP-Server ist nicht erreichbar.', { detail: error.message });
    }
    const sid = response.headers.get('Mcp-Session-Id');
    if (sid) sessionId = sid;
    if (!('id' in message)) return null; // Benachrichtigung: keine Antwort erwartet

    const text = await response.text();
    const type = response.headers.get('Content-Type') || '';
    let replies = [];
    if (type.includes('text/event-stream')) replies = parseSse(text);
    else { try { replies = [JSON.parse(text)]; } catch { replies = []; } }
    const reply = replies.find((m) => m && m.id === message.id) || replies.find((m) => m && (m.result || m.error));

    if (!response.ok || !reply || reply.error) {
      if (/Proxy nicht freigegeben/.test(text)) throw new SourceError(text.trim(), { status: response.status });
      const err = reply?.error;
      const hint = response.status === 429
        ? 'Der MCP-Server begrenzt die Zahl der Anfragen. Bitte in einer Minute erneut versuchen.'
        : err?.message || (response.status === 403
          ? 'Der MCP-Server oder der Proxy hat die Anfrage abgelehnt.'
          : `Der MCP-Server meldet einen Fehler (HTTP ${response.status}).`);
      const e = new SourceError(hint, { status: response.status, detail: text.slice(0, 400), code: err?.code });
      e.supported = err?.data?.supported;
      throw e;
    }
    return reply.result;
  }

  function request(method, params = {}, opts) {
    const body = { jsonrpc: '2.0', id: nextId++, method, params: { ...params } };
    if (mode === 'modern') {
      body.params._meta = {
        ...(params._meta || {}),
        'io.modelcontextprotocol/protocolVersion': MODERN,
        'io.modelcontextprotocol/clientCapabilities': {},
        'io.modelcontextprotocol/clientInfo': clientInfo,
      };
    }
    return post(body, opts);
  }

  async function handshake(opts) {
    const result = await request('initialize', { protocolVersion: legacyVersion, capabilities: {}, clientInfo }, opts);
    if (result?.protocolVersion) legacyVersion = result.protocolVersion;
    await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, opts);
    initialized = true;
  }

  /** Server, die die neue Fassung nicht kennen: auf den Handshake-Ablauf wechseln. */
  function wantsLegacy(error) {
    const supported = Array.isArray(error.supported) ? error.supported : [];
    if (supported.includes(MODERN)) return false;
    const older = supported.find((v) => LEGACY.includes(v)) || (supported.length ? supported[0] : null);
    if (older) { legacyVersion = older; return true; }
    return /protocol version|unsupported version/i.test(error.message || '') && !supported.length;
  }

  async function call(method, params, opts) {
    try {
      return await request(method, params, opts);
    } catch (error) {
      if (opts?.signal?.aborted) throw error;
      if (mode === 'modern' && wantsLegacy(error)) {
        mode = 'legacy';
        return call(method, params, opts);
      }
      if (mode === 'legacy' && !initialized && (error.status === 400 || error.status === 404 || /initiali[sz]|session/i.test(error.message || ''))) {
        await handshake(opts);
        return request(method, params, opts);
      }
      throw error;
    }
  }

  return {
    listTools(opts) {
      if (!toolsPromise) {
        toolsPromise = (async () => {
          const tools = [];
          let cursor;
          for (let page = 0; page < 5; page++) {
            const r = await call('tools/list', cursor ? { cursor } : {}, opts);
            tools.push(...(r?.tools || []));
            cursor = r?.nextCursor;
            if (!cursor) break;
          }
          return tools;
        })().catch((error) => { toolsPromise = null; throw error; });
      }
      return toolsPromise;
    },
    callTool(name, args, opts) {
      return call('tools/call', { name, arguments: args }, opts);
    },
  };
}
