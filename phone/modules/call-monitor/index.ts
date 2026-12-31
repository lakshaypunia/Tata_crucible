import { requireOptionalNativeModule } from 'expo';

export type CallEvent = { stage: 'ringing' | 'answered' | 'dialing' | 'ended'; number: string; dir: 'in' | 'out'; duration: number };
type Native = {
  configure(url: string, pair: string, desk: string): void;
  saveIndex(json: string): Promise<void>;
  lastCall(number: string, since: number): Promise<{ number: string; incoming: boolean; duration: number; at: number } | null>;
  expectCall(number: string): void;
  callDirect(number: string): void;
  addListener(name: 'onCall', fn: (e: CallEvent) => void): { remove(): void };
};
// Null in a browser, where call detection is not possible.
export default requireOptionalNativeModule<Native>('CallMonitor');
