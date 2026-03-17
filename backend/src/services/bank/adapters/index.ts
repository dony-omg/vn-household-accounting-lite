import type { BankAdapter } from '../BankAdapter';
import { VcbAdapter } from './vcb.adapter';
import { VpbAdapter } from './vpb.adapter';
import { MbAdapter } from './mb.adapter';
import { TcbAdapter } from './tcb.adapter';

const registry = new Map<string, BankAdapter>([
  ['VCB', new VcbAdapter()],
  ['VPB', new VpbAdapter()],
  ['MB', new MbAdapter()],
  ['TCB', new TcbAdapter()],
]);

export function getBankAdapter(bankId: string): BankAdapter {
  const adapter = registry.get(bankId.toUpperCase());
  if (!adapter) {
    throw new Error(`No adapter registered for bankId: "${bankId}"`);
  }
  return adapter;
}

export const supportedBanks = Array.from(registry.values()).map((a) => ({
  bankId: a.bankId,
  displayName: a.displayName,
  supportedFormats: a.supportedFormats,
}));
