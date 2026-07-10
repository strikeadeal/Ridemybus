import { describe, expect, it } from 'vitest';
import { STAGE_ORDER } from '@ridemybus/game-core';

describe('@ridemybus/game-core', () => {
  it('exports the shared stage order', () => {
    expect(STAGE_ORDER).toEqual(['colour', 'highLow', 'insideOutside', 'suit']);
  });
});
