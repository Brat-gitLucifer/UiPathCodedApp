import { defineConfig, loadEnv } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

function getBuckets(result) {
  const data = result?.Data;
  const rows = Array.isArray(data) ? data : [];
  return rows.map((row) => ({
    key: row.identifier || row.Key || row.key || '',
    name: row.name || row.Name || row.key || row.identifier || 'Unnamed bucket'
  })).filter((row) => row.key);
}

function getBucketFiles(result) {
  const data = result?.Data;
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  return items.map((row, index) => {
    const fullPath = row.fullPath || row.FullPath || row.path || row.Path || row.name || row.Name || `file-${index + 1}`;
    return {
      fullPath,
      name: fullPath.split('/').filter(Boolean).pop() || fullPath,
      size: row.size || row.Size || null,
      lastModified: row.lastModified || row.LastModified || null
    };
  });
}

function runUip(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('uip.cmd', args, { shell: true });
    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(stderr || stdout || `uip exited with code ${code}`));
        return;
      }

      try {
        const parsed = JSON.parse(stdout);
        if (parsed.Result && parsed.Result !== 'Success') {
          reject(new Error(parsed.Message || 'UiPath CLI command failed'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new Error(`Invalid JSON from uip: ${stdout}`));
      }
    });

    child.on('error', (error) => {
      reject(new Error(`Failed to execute uip.cmd: ${error.message}`));
    });
  });
}

function json(res, statusCode, body) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const folderId = env.VITE_UIPATH_FOLDER_ID || '';
  const baseUrl = env.VITE_UIPATH_BASE_URL || '';
  const folderScope = env.VITE_UIPATH_FOLDER_SCOPE || '';
  const appHost = env.VITE_APP_HOST || 'localhost';
  const appPort = Number(env.VITE_APP_PORT || '5173');
  const appProtocol = env.VITE_APP_PROTOCOL || 'http';
  const appBaseUrl = env.VITE_APP_BASE_URL || `${appProtocol}://${appHost}:${appPort}`;

  const folderArgs = ['--folder-path', folderScope];

  async function apiHandler(req, res) {
    try {
      if (req.url === '/api/config' && req.method === 'GET') {
        json(res, 200, { folderId, baseUrl, folderScope });
        return;
      }

      if (req.url === '/api/buckets' && req.method === 'GET') {
        const result = await runUip(['resource', 'buckets', 'list', ...folderArgs, '--output', 'json']);
        json(res, 200, { items: getBuckets(result) });
        return;
      }

      if (req.url.startsWith('/api/files') && req.method === 'GET') {
        const requestUrl = new URL(req.url, appBaseUrl);
        const bucketKey = requestUrl.searchParams.get('bucketKey');
        if (!bucketKey) {
          json(res, 400, { error: 'bucketKey is required' });
          return;
        }

        const result = await runUip(['resource', 'bucket-files', 'list', bucketKey, ...folderArgs, '--output', 'json']);
        json(res, 200, { items: getBucketFiles(result) });
        return;
      }

      if (req.url === '/api/upload' && req.method === 'POST') {
        const { bucketKey, fileName, contentBase64 } = await readBody(req);
        if (!bucketKey || !fileName || !contentBase64) {
          json(res, 400, { error: 'bucketKey, fileName and contentBase64 are required' });
          return;
        }

        const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'uip-bucket-'));
        const tempPath = path.join(tmpDir, path.basename(fileName));
        await fs.writeFile(tempPath, Buffer.from(contentBase64, 'base64'));

        try {
          await runUip([
            'resource', 'bucket-files', 'upload', bucketKey, fileName,
            ...folderArgs, '--file', tempPath, '--output', 'json'
          ]);
        } finally {
          await fs.rm(tmpDir, { recursive: true, force: true });
        }

        json(res, 200, { ok: true });
        return;
      }

      if (req.url === '/api/download' && req.method === 'POST') {
        const { bucketKey, fileName } = await readBody(req);
        if (!bucketKey || !fileName) {
          json(res, 400, { error: 'bucketKey and fileName are required' });
          return;
        }

        const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'uip-download-'));
        const tempPath = path.join(tmpDir, path.basename(fileName));

        try {
          await runUip([
            'resource', 'bucket-files', 'download', bucketKey, fileName,
            ...folderArgs, '--destination', tempPath, '--output', 'json'
          ]);
          const buffer = await fs.readFile(tempPath);
          json(res, 200, { fileName: path.basename(fileName), contentBase64: buffer.toString('base64') });
          return;
        } finally {
          await fs.rm(tmpDir, { recursive: true, force: true });
        }
      }

      json(res, 404, { error: 'Not found' });
    } catch (error) {
      json(res, 500, { error: error.message });
    }
  }

  return {
    server: {
      host: appHost,
      port: appPort
    },
    plugins: [
      {
        name: 'uipath-bucket-api',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (!req.url || !req.url.startsWith('/api/')) {
              next();
              return;
            }
            apiHandler(req, res);
          });
        }
      }
    ]
  };
});
