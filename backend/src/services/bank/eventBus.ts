/**
 * Event bus for asynchronous reconciliation triggers.
 *
 * Default implementation uses Node.js EventEmitter.
 * Can be replaced with a Redis pub/sub adapter by setting REDIS_URL
 * in the environment — the interface remains the same.
 *
 * Events:
 *   "bank:import:ready" — payload: { importId, businessProfileId }
 */

import { EventEmitter } from 'events';

export interface EventBus {
  publish(event: string, payload: unknown): void;
  subscribe(event: string, handler: (payload: unknown) => void): void;
}

class LocalEventBus implements EventBus {
  private emitter = new EventEmitter();

  publish(event: string, payload: unknown): void {
    this.emitter.emit(event, payload);
  }

  subscribe(event: string, handler: (payload: unknown) => void): void {
    this.emitter.on(event, handler);
  }
}

// Singleton — swap this for a RedisEventBus when REDIS_URL is set
export const eventBus: EventBus = new LocalEventBus();

export const BANK_IMPORT_READY = 'bank:import:ready';

export interface BankImportReadyPayload {
  importId: string;
  businessProfileId: string;
}
