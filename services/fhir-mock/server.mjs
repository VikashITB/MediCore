import http from 'node:http';

const port = Number(process.env.PORT ?? 4100);
const allowed = new Set(['Patient', 'Appointment', 'Encounter', 'Observation']);
const resources = new Map();

function outcome(status, code, diagnostics) {
  return { resourceType: 'OperationOutcome', issue: [{ severity: status >= 500 ? 'error' : 'error', code, diagnostics }] };
}
function send(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/fhir+json', 'cache-control': 'no-store' });
  response.end(JSON.stringify(body));
}
function parsePath(url) {
  const parts = new URL(url, 'http://localhost').pathname.split('/').filter(Boolean);
  if (parts.length !== 4 || parts[0] !== 'fhir' || parts[1] !== 'r4') return null;
  return { type: parts[2], id: decodeURIComponent(parts[3]) };
}

const server = http.createServer((request, response) => {
  if (request.method === 'GET' && new URL(request.url, 'http://localhost').pathname === '/health') return send(response, 200, { status: 'ok', service: 'local-fhir-mock' });
  const target = parsePath(request.url);
  if (!target || !allowed.has(target.type)) return send(response, 404, outcome(404, 'not-found', 'FHIR resource endpoint was not found'));
  const key = `${target.type}/${target.id}`;
  if (request.method === 'GET') return resources.has(key) ? send(response, 200, resources.get(key)) : send(response, 404, outcome(404, 'not-found', 'FHIR resource was not found'));
  if (request.method !== 'PUT') return send(response, 405, outcome(405, 'not-supported', 'Only GET and PUT are supported by the local mock'));
  let data = '';
  request.on('data', (chunk) => { data += chunk; if (data.length > 1024 * 1024) request.destroy(); });
  request.on('end', () => {
    try {
      const resource = JSON.parse(data);
      if (!resource || resource.resourceType !== target.type || resource.id !== target.id) return send(response, 400, outcome(400, 'invalid', 'resourceType and id must match the request path'));
      const existed = resources.has(key);
      resources.set(key, resource);
      return send(response, existed ? 200 : 201, resource);
    } catch { return send(response, 400, outcome(400, 'invalid', 'Request body must be valid JSON')); }
  });
});

server.listen(port, '0.0.0.0', () => console.log(`local FHIR mock listening on ${port}`));
