import { devices, expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

async function contextWithRevisionTracking(browser: Browser, storageState?: Awaited<ReturnType<BrowserContext['storageState']>>) {
  const context = await browser.newContext({ ...devices['iPhone 15'], storageState });
  await context.addInitScript(() => {
    (window as Window & { __roomRevision?: number }).__roomRevision = -1;
    const NativeWebSocket = window.WebSocket;
    class TrackedWebSocket extends NativeWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        this.addEventListener('message', event => {
          try {
            const message = JSON.parse(String(event.data)) as { type?: string; view?: { revision?: number } };
            if (message.type === 'snapshot' && typeof message.view?.revision === 'number') {
              (window as Window & { __roomRevision?: number }).__roomRevision = message.view.revision;
            }
          } catch { /* The application owns protocol validation. */ }
        });
      }
    }
    window.WebSocket = TrackedWebSocket;
  });
  return context;
}

async function revision(page: Page) {
  return page.evaluate(() => (window as Window & { __roomRevision?: number }).__roomRevision ?? -1);
}

test('two iPhones pause and reconnect without leaking cards', async ({ browser }) => {
  const aliceContext = await contextWithRevisionTracking(browser);
  let bobContext = await contextWithRevisionTracking(browser);
  const alice = await aliceContext.newPage();
  let bob = await bobContext.newPage();

  await alice.goto('/Ridemybus/');
  await alice.getByRole('button', { name: 'Play online' }).click();
  await alice.getByLabel('Display name').fill('Alice');
  await alice.getByRole('button', { name: 'Create room' }).click();
  const codeRegion = alice.getByLabel(/^Room code /);
  await expect(codeRegion).toBeVisible();
  const roomCode = (await codeRegion.textContent())?.trim();
  if (!roomCode) throw new Error('room code missing');

  await bob.goto(`/Ridemybus/?room=${roomCode}`);
  await bob.getByLabel('Display name').fill('Bob');
  await bob.getByRole('button', { name: 'Join room' }).click();
  await expect(alice.getByRole('listitem').filter({ hasText: 'Bob' })).toBeVisible();
  await alice.getByRole('button', { name: 'Start game' }).click();

  await alice.getByRole('button', { name: 'Start my turn' }).click();
  const guesses = ['Red', 'Higher', 'Inside', '♠ Spades'];
  let privateCardName = '';
  for (const [stage, guess] of guesses.entries()) {
    await alice.getByRole('button', { name: guess }).click();
    const privateCard = alice.getByRole('group', { name: 'Card table' }).getByLabel(/ of (spades|hearts|diamonds|clubs)$/).last();
    await expect(privateCard).toBeVisible();
    privateCardName = await privateCard.getAttribute('aria-label') ?? '';
    if (!privateCardName) throw new Error('private card label missing');
    await expect(bob.getByLabel(privateCardName, { exact: true })).toHaveCount(0);
    await alice.getByRole('button', { name: stage === 3 ? 'Lock in my hand' : 'Next stage' }).click();
  }

  await bob.getByRole('button', { name: 'Start my turn' }).click();
  await bob.getByRole('button', { name: 'Red' }).click();
  const bobPrivateCard = bob.getByRole('group', { name: 'Card table' }).getByLabel(/ of (spades|hearts|diamonds|clubs)$/).last();
  await expect(bobPrivateCard).toBeVisible();
  const bobPrivateCardName = await bobPrivateCard.getAttribute('aria-label');
  if (!bobPrivateCardName) throw new Error('Bob private card label missing');
  await expect(alice.getByLabel(bobPrivateCardName, { exact: true })).toHaveCount(0);
  await expect.poll(async () => revision(alice)).toBe(await revision(bob));

  const bobStorage = await bobContext.storageState();
  await bobContext.close();
  await expect(alice.getByRole('status')).toContainText('Connection interrupted');

  bobContext = await contextWithRevisionTracking(browser, bobStorage);
  bob = await bobContext.newPage();
  await bob.goto(`/Ridemybus/?room=${roomCode}`);
  await expect(bob.getByRole('group', { name: 'Card table' })).toBeVisible();
  await expect(alice.getByRole('group', { name: 'Card table' })).toBeVisible();
  await expect(bob.getByLabel(bobPrivateCardName, { exact: true })).toBeVisible();
  await expect(alice.getByLabel(bobPrivateCardName, { exact: true })).toHaveCount(0);
  await expect(bob.getByLabel('Stage 1 of 4: Red or Black')).toBeVisible();
  await expect(alice.getByLabel('Stage 1 of 4: Red or Black')).toBeVisible();
  await expect(bob.getByRole('button', { name: 'Next stage' })).toBeVisible();
  await expect(alice.getByRole('button', { name: 'Next stage' })).toHaveCount(0);
  await expect(alice.getByRole('status')).toHaveCount(0);
  await expect.poll(async () => revision(bob)).toBe(await revision(alice));
  expect(await revision(alice)).toBeGreaterThan(0);

  await Promise.all([aliceContext.close(), bobContext.close()]);
});
