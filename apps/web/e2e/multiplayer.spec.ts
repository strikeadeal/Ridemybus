import { devices, expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

async function contextWithRevisionTracking(browser: Browser, storageState?: Awaited<ReturnType<BrowserContext['storageState']>>) {
  const context = await browser.newContext({ ...devices['iPhone 15'], storageState });
  await context.addInitScript(() => {
    type RoomTestState = Window & {
      __roomRevision?: number;
      __roomLastCommandId?: string;
      __roomAcknowledgements?: string[];
    };
    const roomTestState = window as RoomTestState;
    roomTestState.__roomRevision = -1;
    roomTestState.__roomAcknowledgements = [];
    const NativeWebSocket = window.WebSocket;
    class TrackedWebSocket extends NativeWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        this.addEventListener('message', event => {
          try {
            const message = JSON.parse(String(event.data)) as { type?: string; view?: { revision?: number } };
            if (message.type === 'snapshot' && typeof message.view?.revision === 'number') {
              roomTestState.__roomRevision = message.view.revision;
            }
            if (message.type === 'ack' && typeof message.clientCommandId === 'string') {
              roomTestState.__roomAcknowledgements?.push(message.clientCommandId);
            }
          } catch { /* The application owns protocol validation. */ }
        });
      }

      send(data: string | ArrayBufferLike | Blob | ArrayBufferView): void {
        try {
          const message = JSON.parse(String(data)) as { type?: string; clientCommandId?: string };
          if (message.type === 'command' && typeof message.clientCommandId === 'string') {
            roomTestState.__roomLastCommandId = message.clientCommandId;
          }
        } catch { /* The application owns protocol validation. */ }
        super.send(data);
      }
    }
    window.WebSocket = TrackedWebSocket;
  });
  return context;
}

async function revision(page: Page) {
  return page.evaluate(() => (window as Window & { __roomRevision?: number }).__roomRevision ?? -1);
}

async function actAndWaitForRevision(page: Page, action: () => Promise<void>) {
  const before = await revision(page);
  const previousCommandId = await page.evaluate(() =>
    (window as Window & { __roomLastCommandId?: string }).__roomLastCommandId ?? null);
  await action();
  let commandId: string | null = null;
  await expect.poll(async () => {
    commandId = await page.evaluate((previous) => {
      const current = (window as Window & { __roomLastCommandId?: string }).__roomLastCommandId;
      return current && current !== previous ? current : null;
    }, previousCommandId);
    return commandId !== null;
  }).toBe(true);
  if (!commandId) throw new Error('room command was not sent');
  await expect.poll(() => page.evaluate((id) =>
    (window as Window & { __roomAcknowledgements?: string[] }).__roomAcknowledgements?.includes(id) ?? false,
  commandId)).toBe(true);
  await expect.poll(() => revision(page)).toBeGreaterThan(before);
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
  await actAndWaitForRevision(alice, () => alice.getByRole('button', { name: 'Start game' }).click());

  await actAndWaitForRevision(alice, () => alice.getByRole('button', { name: 'Start my turn' }).click());
  const guesses = ['Red', 'Higher', 'Inside', '♠ Spades'];
  let privateCardName = '';
  for (const [stage, guess] of guesses.entries()) {
    await actAndWaitForRevision(alice, () => alice.getByRole('button', { name: guess }).click());
    const privateCard = alice.getByRole('group', { name: 'Card table' }).getByLabel(/ of (spades|hearts|diamonds|clubs)$/).last();
    await expect(privateCard).toBeVisible();
    privateCardName = await privateCard.getAttribute('aria-label') ?? '';
    if (!privateCardName) throw new Error('private card label missing');
    await expect(bob.getByLabel(privateCardName, { exact: true })).toHaveCount(0);
    await actAndWaitForRevision(alice, () => alice.getByRole('button', { name: stage === 3 ? 'Lock in my hand' : 'Next stage' }).click());
  }

  await actAndWaitForRevision(bob, () => bob.getByRole('button', { name: 'Start my turn' }).click());
  await actAndWaitForRevision(bob, () => bob.getByRole('button', { name: 'Red' }).click());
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

test('the bus rider answers the four calls while the other player spectates', async ({ browser }) => {
  const aliceContext = await contextWithRevisionTracking(browser);
  const bobContext = await contextWithRevisionTracking(browser);
  const alice = await aliceContext.newPage();
  const bob = await bobContext.newPage();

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
  await actAndWaitForRevision(alice, () => alice.getByRole('button', { name: 'Start game' }).click());

  // Phase One for both players — the guesses don't need to be right.
  for (const page of [alice, bob]) {
    await actAndWaitForRevision(page, () => page.getByRole('button', { name: 'Start my turn' }).click());
    const guesses = ['Red', 'Higher', 'Inside', '♠ Spades'];
    for (const [stage, guess] of guesses.entries()) {
      await actAndWaitForRevision(page, () => page.getByRole('button', { name: guess }).click());
      await actAndWaitForRevision(page, () => page.getByRole('button', { name: stage === 3 ? 'Lock in my hand' : 'Next stage' }).click());
    }
  }

  // Phase Two — the host flips through all 15 pyramid cards.
  for (let card = 0; card < 15; card += 1) {
    await actAndWaitForRevision(alice, () => alice.getByRole('button', { name: 'Flip this card' }).click());
    await actAndWaitForRevision(alice, () => alice.getByRole('button', { name: 'Next card' }).click());
  }

  // Phase Three — one player rides, the other spectates.
  await expect(alice.getByText('Phase Three — Riding the Bus')).toBeVisible();
  await expect(bob.getByText('Phase Three — Riding the Bus')).toBeVisible();
  let aliceIsRider = false;
  await expect.poll(async () => {
    if (await alice.getByRole('button', { name: 'Red', exact: true }).count()) { aliceIsRider = true; return true; }
    return (await bob.getByRole('button', { name: 'Red', exact: true }).count()) > 0;
  }).toBe(true);
  const rider = aliceIsRider ? alice : bob;
  const spectatorPage = aliceIsRider ? bob : alice;

  await expect(rider.getByRole('heading', { name: 'Red or Black' })).toBeVisible();
  await expect(spectatorPage.getByText(/Waiting for (Alice|Bob) to call it\./)).toBeVisible();
  await expect(spectatorPage.getByRole('button', { name: 'Red', exact: true })).toHaveCount(0);

  await actAndWaitForRevision(rider, () => rider.getByRole('button', { name: 'Red', exact: true }).click());
  // The deck is server-shuffled, so accept either outcome and assert its flow.
  const wrongBanner = rider.getByText('Wrong — drink one. Back to question 1.');
  const correctBanner = rider.getByText('Correct.', { exact: true });
  await expect(wrongBanner.or(correctBanner)).toBeVisible();

  if (await wrongBanner.isVisible()) {
    await expect(spectatorPage.getByText('Wrong — drink one. Back to question 1.')).toBeVisible();
    await actAndWaitForRevision(rider, () => rider.getByRole('button', { name: 'Draw again' }).click());
    await expect(rider.getByText('Drinks so far: 1')).toBeVisible();
    await expect(rider.getByRole('heading', { name: 'Red or Black' })).toBeVisible();
  } else {
    await expect(spectatorPage.getByText('Correct.', { exact: true })).toBeVisible();
    await actAndWaitForRevision(rider, () => rider.getByRole('button', { name: 'Next question' }).click());
    await expect(rider.getByRole('heading', { name: 'Higher or Lower' })).toBeVisible();
    await expect(spectatorPage.getByText(/Waiting for (Alice|Bob) to call it\./)).toBeVisible();
  }

  await Promise.all([aliceContext.close(), bobContext.close()]);
});
