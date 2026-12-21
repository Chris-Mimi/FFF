export type GymMembershipStatus = 'active' | 'expired' | 'cancelled';

/** Row of gym_contract_types — coach-editable in Admin → Memberships → Contract types. */
export interface GymContractType {
  key: string;
  label: string;
  months: number;
}

export interface GymMembership {
  id: string;
  member_id: string;
  contract_type: string;  // gym_contract_types.key
  contract: Pick<GymContractType, 'label' | 'months'> | null;
  start_date: string;   // YYYY-MM-DD
  end_date: string;     // YYYY-MM-DD
  status: GymMembershipStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export const MAX_CONTRACT_MONTHS = 60;  // matches the DB check on gym_contract_types.months

/**
 * Compute end_date from start_date and the contract length.
 * Adds N months to the start_date; the result is the day BEFORE the next
 * contract anniversary (e.g. 2026-05-10 + 12mo → 2027-05-09).
 */
export function computeContractEndDate(startDate: string, months: number): string {
  const [y, m, d] = startDate.split('-').map(Number);
  const end = new Date(Date.UTC(y, m - 1 + months, d));
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}
