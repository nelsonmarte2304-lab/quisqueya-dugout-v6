import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json'
});

export function createQuisqueyaServer({ rootDir = __dirname } = {}){
  return http.createServer(async (req, res) => {
    try{
      if(req.method !== 'GET' && req.method !== 'HEAD'){
        res.writeHead(405);
        return res.end();
      }
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      const pathname = decodeURIComponent(url.pathname);
      const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const resolved = path.resolve(rootDir, relPath);
      const rootPrefix = path.resolve(rootDir) + path.sep;
      if(resolved !== path.resolve(rootDir) && !resolved.startsWith(rootPrefix)){
        res.writeHead(403);
        return res.end('Forbidden');
      }
      const stat = await fs.stat(resolved).catch(() => null);
      if(!stat || !stat.isFile()){
        res.writeHead(404);
        return res.end('Not found');
      }
      const ext = path.extname(resolved).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      if(req.method === 'HEAD') return res.end();
      const content = await fs.readFile(resolved);
      res.end(content);
    }catch(err){
      console.error('[server.mjs]', err);
      if(!res.headersSent){
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Error interno del servidor');
      }
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if(isMain){
  const port = Number(process.env.PORT ?? 8080) || 8080;
  const host = process.env.HOST ?? '0.0.0.0';
  const server = createQuisqueyaServer({ rootDir: __dirname });
  server.listen(port, host, () => {
    console.log(`Quisqueya Dugout V6 — Bloque 19 · Servidor local activo en http://localhost:${port}`);
  });
}
