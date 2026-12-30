import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createApp } from '../src/app.js';

export async function startApi(t, db, readings) {
  const env = {
    nodeEnv: 'test', timezone: 'Asia/Kolkata', clientOrigin: 'https://client.example',
    jwtSecret: randomBytes(32).toString('hex'),
  };
  const server = createApp(db, env, undefined, readings).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function request(method, path, body, cookie, origin = env.clientOrigin, extraHeaders = {}) {
    const headers = { Origin: origin, 'Content-Type': 'application/json', ...extraHeaders };
    if (cookie) headers.Cookie = cookie;
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    return {
      status: response.status,
      cacheControl: response.headers.get('cache-control'),
      data: response.status === 204 ? null : await response.json(),
      cookie: response.headers.get('set-cookie')?.split(';')[0],
    };
  }
  return { request, env };
}
