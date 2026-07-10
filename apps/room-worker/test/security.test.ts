import { env, SELF } from 'cloudflare:test';
import { expect, it, vi } from 'vitest';

const origin = 'http://localhost:5173';
const body = JSON.stringify({ protocolVersion: 1, displayName: 'Alice' });

it.each([
  ['oversized body', new Request('https://rooms.test/rooms', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: 'x'.repeat(16_385) }), 413],
  ['unsupported origin', new Request('https://rooms.test/rooms', { method: 'POST', headers: { origin: 'https://attacker.test', 'content-type': 'application/json' }, body }), 403],
  ['wrong content type', new Request('https://rooms.test/rooms', { method: 'POST', headers: { origin, 'content-type': 'text/plain' }, body }), 415],
  ['invalid bearer', new Request('https://rooms.test/rooms/ABC234/socket-ticket', { method: 'POST', headers: { origin, authorization: 'Basic bad' } }), 401],
] as const)('rejects %s', async (_label, request, status) => {
  expect((await SELF.fetch(request)).status).toBe(status);
});

it('rate limits repeated creates without logging request secrets', async () => {
  const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  let status = 0;
  for (let i = 0; i < 26; i++) status = (await SELF.fetch('https://rooms.test/rooms', {
    method: 'POST', headers: { origin, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' }, body,
  })).status;
  expect(status).toBe(429);
  expect(JSON.stringify(spy.mock.calls)).not.toMatch(/reconnectToken|ticket|"deck"/);
  spy.mockRestore();
  void env;
});
