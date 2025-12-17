// Vercel Serverless Function - Xandeum pRPC Proxy
import { request as httpRequest } from 'http';

const ENDPOINTS = [
  { host: '45.151.122.71', port: 6000, path: '/rpc' },
  { host: '192.190.136.36', port: 6000, path: '/rpc' },
  { host: '62.171.135.107', port: 6000, path: '/rpc' },
  { host: '154.38.175.38', port: 6000, path: '/rpc' },
];

function tryEndpoint(endpoint, body) {
  return new Promise((resolve, reject) => {
    const jsonBody = JSON.stringify(body);
    const req = httpRequest({
      hostname: endpoint.host,
      port: endpoint.port,
      path: endpoint.path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(jsonBody),
      },
      timeout: 8000,
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, data: JSON.parse(data) });
        } catch (e) {
          reject(new Error('Invalid JSON'));
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
    req.write(jsonBody);
    req.end();
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') return res.json({ status: 'ok', endpoints: ENDPOINTS.length });

  const body = req.body || { jsonrpc: '2.0', method: 'get-pods-with-stats', id: Date.now() };

  for (const endpoint of ENDPOINTS) {
    try {
      const response = await tryEndpoint(endpoint, body);
      if (response.ok) {
        res.setHeader('Cache-Control', 'public, s-maxage=15');
        return res.json(response.data);
      }
    } catch (e) {
      console.log(`Failed ${endpoint.host}: ${e.message}`);
    }
  }
  return res.status(502).json({ error: 'All endpoints failed' });
}
