import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../env';

export class RoomObject extends DurableObject<Env> {
  async fetch(): Promise<Response> {
    return new Response('Not found', { status: 404 });
  }
}
