import { afterEach, expect, it, vi } from 'vitest';
import { createOnlineApi, OnlineApiError } from './api';
import { PROTOCOL_VERSION } from '@ridemybus/protocol';

afterEach(() => vi.unstubAllGlobals());

it('validates ticket responses and sends reconnect credentials only in authorization', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ protocolVersion: PROTOCOL_VERSION, ticket: 'one-use', expiresInMs: 30_000 }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  const api = createOnlineApi('https://rooms.example');
  await expect(api.requestSocketTicket('ABC234', 'reconnect-secret')).resolves.toMatchObject({ ticket: 'one-use' });
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).not.toContain('reconnect-secret');
  expect(init.headers.authorization).toBe('Bearer reconnect-secret');
  expect(init.cache).toBe('no-store');
});

it('rejects malformed successful responses', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ticket: 'bad' }), { status: 200 })));
  await expect(createOnlineApi('https://rooms.example').requestSocketTicket('ABC234', 'token'))
    .rejects.toEqual(expect.objectContaining<Partial<OnlineApiError>>({ code: 'INVALID_MESSAGE' }));
});

it('accepts only strict public error responses', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
    protocolVersion: PROTOCOL_VERSION, code: 'CLIENT_UPDATE_REQUIRED', message: 'Update required.',
  }), { status: 409 })));
  await expect(createOnlineApi('https://rooms.example').createRoom('Alice'))
    .rejects.toEqual(expect.objectContaining<Partial<OnlineApiError>>({ code: 'CLIENT_UPDATE_REQUIRED' }));
});
