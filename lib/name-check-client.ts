import { authFetch } from '@/lib/auth-fetch';

// Browser side of the S444 unique-name rule (see lib/memberNames.ts).
// Throws if the check itself fails, so callers don't save on an unknown result.
export async function isMemberNameTakenClient(name: string, excludeId?: string | null): Promise<boolean> {
  const res = await authFetch('/api/members/name-check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, excludeId: excludeId ?? null }),
  });
  if (!res.ok) throw new Error('name-check failed');
  const { taken } = await res.json();
  return !!taken;
}
