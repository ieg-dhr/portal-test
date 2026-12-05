// Schlanker Client für das Model Context Protocol (Streamable HTTP).
// Unterstützt zustandslose Server (direkter Aufruf) und Server mit
// initialize-Handshake und Sitzungskennung (Mcp-Session-Id).
// Antworten dürfen als JSON oder als Server-Sent Events kommen.

import { SourceError } from './util.js';

const DEFAULT_VERSION = '2026-07-28';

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

function needsHandshake(error) {
  return error.status === 400 || error.status === 404 || [-32600, -32001, -32002].includes(error.code)
    || /initiali[sz]|session/i.test(error.message || '');
}

export function createMcpClient(endpoint, { clientInfo = { name: 'quellensuche', version: '1.0' }, protocolVersion = DEFAULT_VERSION } = {}) {
  let sessionId = null;
  let version = protocolVersion;
  let initialized = false;
  let nextId = 1;
  let toolsPromise = null;

  async function post(message, { signal, timeout = 30000 } = {}) {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': version,
    };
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
        : response.status === 403
          ? 'Der MCP-Server oder der Proxy hat die Anfrage abgelehnt.'
          : err?.message || `Der MCP-Server meldet einen Fehler (HTTP ${response.status}).`;
      throw new SourceError(hint, { status: response.status, detail: text.slice(0, 400), code: err?.code });
    }
    return reply.result;
  }

  const request = (method, params, opts) => post({ jsonrpc: '2.0', id: nextId++, method, params }, opts);

  async function handshake(opts) {
    const result = await request('initialize', { protocolVersion: version, capabilities: {}, clientInfo }, opts);
    if (result?.protocolVersion) version = result.protocolVersion;
    await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, opts);
    initialized = true;
  }

  /** Aufruf ohne Handshake versuchen; verlangt der Server einen, nachholen. */
  async function call(method, params, opts) {
    try {
      return await request(method, params, opts);
    } catch (error) {
      if (initialized || opts?.signal?.aborted || !needsHandshake(error)) throw error;
      await handshake(opts);
      return request(method, params, opts);
    }
  }

  return {
    listTools(opts) {
      if (!toolsPromise) {
        toolsPromise = call('tools/list', {}, opts)
          .then((r) => r?.tools || [])
          .catch((error) => { toolsPromise = null; throw error; });
      }
      return toolsPromise;
    },
    callTool(name, args, opts) {
      return call('tools/call', { name, arguments: args }, opts);
    },
  };
}
