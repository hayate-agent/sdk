import { createClient } from './client.js';

export function serverOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.href !== url.origin + '/') throw Error('Enter an HTTPS server origin without a path.');
  return url.origin;
}

// Native transport owns the cookie jar. Never follow a redirect with credentials.
export function connect(server, send) {
  const origin = serverOrigin(server);
  return createClient(async (path, body) => {
    const response = await send(origin + path, {
      credentials: 'include', redirect: 'error',
      ...(body === undefined ? {} : { method: 'POST', headers: { Origin: origin, 'X-Hayate-WebUI': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    if (!response.ok) throw Object.assign(Error(`HTTP ${response.status}`), { status: response.status });
    return response.json();
  });
}
