import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DEFAULT_STATE_FILE = path.join(__dirname, 'data', 'mercadona-state.json');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const PUBLIC_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, PUT, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Client-Id',
  'Cache-Control': 'no-cache',
};

export function getLocalIPs() {
  const ips = [];
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const net of entries || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function readRequestBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload demasiado grande'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function createServer(publicDir = PUBLIC_DIR, stateFile = DEFAULT_STATE_FILE) {
  const sseClients = new Set();

  async function readSharedState() {
    try {
      const raw = await fs.readFile(stateFile, 'utf8');
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async function writeSharedState(stateObj) {
    await fs.mkdir(path.dirname(stateFile), { recursive: true });
    const tmpFile = `${stateFile}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(stateObj, null, 2), 'utf8');
    await fs.rename(tmpFile, stateFile);
  }

  function broadcastState(stateObj, sourceClientId = '') {
    const payload = JSON.stringify({ state: stateObj, sourceClientId });
    for (const client of sseClients) {
      try {
        client.write(`event: state\ndata: ${payload}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, PUBLIC_HEADERS);
        res.end();
        return;
      }

      const reqUrl = new URL(req.url || '/', 'http://localhost');
      const pathname = decodeURIComponent(reqUrl.pathname);

      if (pathname === '/api/info' && req.method === 'GET') {
        const port = server.address()?.port || PORT;
        const urls = [`http://localhost:${port}`, ...getLocalIPs().map((ip) => `http://${ip}:${port}`)];
        res.writeHead(200, { ...PUBLIC_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ port, urls, clients: sseClients.size }));
        return;
      }

      if (pathname === '/api/state' && req.method === 'GET') {
        const stateObj = await readSharedState();
        res.writeHead(200, { ...PUBLIC_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ state: stateObj }));
        return;
      }

      if (pathname === '/api/state' && (req.method === 'PUT' || req.method === 'POST')) {
        const raw = await readRequestBody(req);
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) {
          res.writeHead(400, { ...PUBLIC_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Estado inválido' }));
          return;
        }
        await writeSharedState(parsed);
        const clientId = String(req.headers['x-client-id'] || '');
        broadcastState(parsed, clientId);
        res.writeHead(200, { ...PUBLIC_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (pathname === '/api/stream' && req.method === 'GET') {
        res.writeHead(200, {
          ...PUBLIC_HEADERS,
          'Content-Type': 'text/event-stream; charset=utf-8',
          Connection: 'keep-alive',
        });
        res.write('event: ping\ndata: ok\n\n');
        sseClients.add(res);
        const keepAlive = setInterval(() => {
          try {
            res.write(': keepalive\n\n');
          } catch {
            clearInterval(keepAlive);
          }
        }, 25000);
        req.on('close', () => {
          clearInterval(keepAlive);
          sseClients.delete(res);
        });
        return;
      }

      const safePath = pathname === '/' ? '/index.html' : pathname;
      const resolvedPath = path.resolve(publicDir, `.${safePath}`);
      if (!resolvedPath.startsWith(path.resolve(publicDir))) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Acceso denegado');
        return;
      }

      const data = await fs.readFile(resolvedPath);
      const ext = path.extname(resolvedPath).toLowerCase();
      res.writeHead(200, {
        ...PUBLIC_HEADERS,
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      });
      res.end(data);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('No encontrado');
        return;
      }
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Error interno del servidor');
    }
  });

  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const server = createServer();
  server.listen(PORT, HOST, () => {
    const ips = getLocalIPs();
    console.log('Mercaclavazo - Lista de la compra disponible en:');
    console.log(`  - Local:   http://localhost:${PORT}`);
    for (const ip of ips) {
      console.log(`  - Red/LAN: http://${ip}:${PORT}`);
    }
  });
}
