// Xandeum pRPC Proxy Server
// Deploy to Railway, Render, Fly.io, or any Node.js host
// Uses native http module for reliability

import { request as httpRequest } from 'http';

const ENDPOINTS = [
  { host: '45.151.122.71', port: 6000, path: '/rpc' },
  { host: '192.190.136.36', port: 6000, path: '/rpc' },
  { host: '62.171.135.107', port: 6000, path: '/rpc' },
  { host: '154.38.175.38', port: 6000, path: '/rpc' },
  { host: '152.53.236.91', port: 6000, path: '/rpc' },
];

const PORT = process.env.PORT || 3001;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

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
          reject(new Error('Invalid JSON response'));
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });

    req.write(jsonBody);
    req.end();
  });
}

async function handleRequest(req, res) {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders);
    res.end();
    return;
  }

  // Health check
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, corsHeaders);
    res.end(JSON.stringify({ status: 'ok', endpoints: ENDPOINTS.length }));
    return;
  }

  // Only allow POST to /
  if (req.method !== 'POST') {
    res.writeHead(405, corsHeaders);
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  // Collect body
  let body = '';
  for await (const chunk of req) {
    body += chunk;
  }

  let parsedBody;
  try {
    parsedBody = JSON.parse(body);
  } catch {
    // Default to get-pods-with-stats
    parsedBody = { jsonrpc: '2.0', method: 'get-pods-with-stats', id: Date.now() };
  }

  // Try each endpoint
  for (const endpoint of ENDPOINTS) {
    try {
      console.log(`[${new Date().toISOString()}] Trying: ${endpoint.host}:${endpoint.port}`);
      const response = await tryEndpoint(endpoint, parsedBody);

      if (response.ok) {
        console.log(`[${new Date().toISOString()}] Success from: ${endpoint.host}:${endpoint.port}`);

        res.writeHead(200, {
          ...corsHeaders,
          'Cache-Control': 'public, max-age=15',
        });
        res.end(JSON.stringify(response.data));
        return;
      }
    } catch (error) {
      console.log(`[${new Date().toISOString()}] Failed ${endpoint.host}:${endpoint.port}: ${error.message}`);
    }
  }

  // All failed
  res.writeHead(502, corsHeaders);
  res.end(JSON.stringify({ error: 'All pRPC endpoints unreachable' }));
}

// Create server using native http module
import { createServer } from 'http';

const server = createServer(handleRequest);

server.listen(PORT, () => {
  console.log(`🚀 Xandeum pRPC Proxy running on port ${PORT}`);
  console.log(`📡 Endpoints configured: ${ENDPOINTS.length}`);
  console.log(`🔗 Health check: http://localhost:${PORT}/health`);
});
