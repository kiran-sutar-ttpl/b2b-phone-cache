import { PhoneFinderInputs, ProviderResponse } from './types';

let callCount = 0;

/**
 * Simulates an expensive 3rd-party API call.
 * Delays 2 seconds, returns a mock phone number.
 */
export async function fetchFromProvider(inputs: PhoneFinderInputs): Promise<ProviderResponse> {
  callCount++;
  const currentCall = callCount;
  console.log(`[Provider] Call #${currentCall} started`);

  await new Promise((resolve) => setTimeout(resolve, 2000));

  // Generate a deterministic mock phone based on inputs
  const seed = JSON.stringify(inputs);
  const hash = Array.from(seed).reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const phone = `+1${String(hash % 10000000000).padStart(10, '0')}`;

  console.log(`[Provider] Call #${currentCall} resolved -> ${phone}`);
  return { phone, status: 'found' };
}

export function getProviderCallCount(): number {
  return callCount;
}

export function resetProviderCallCount(): void {
  callCount = 0;
}
