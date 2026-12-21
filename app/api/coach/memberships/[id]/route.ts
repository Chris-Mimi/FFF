import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireCoach, isAuthError } from '@/lib/auth-api';
import { computeContractEndDate, type GymMembershipStatus } from '@/types/membership';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const VALID_STATUSES: GymMembershipStatus[] = ['active', 'expired', 'cancelled'];

// PATCH /api/coach/memberships/[id]
// Body: { contractType?, startDate?, notes?, status? }
// If contractType OR startDate changes, end_date is recomputed.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const coach = await requireCoach(request);
  if (isAuthError(coach)) return coach;

  const { id } = await params;
  const body = (await request.json()) as {
    contractType?: string;
    startDate?: string;
    notes?: string | null;
    status?: string;
  };

  const update: Record<string, unknown> = {};
  let needsRecompute = false;
  let nextContractType: string | null = null;
  let nextStartDate: string | null = null;

  if (body.contractType !== undefined) {
    update.contract_type = body.contractType;
    nextContractType = body.contractType;
    needsRecompute = true;
  }
  if (body.startDate !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.startDate)) {
      return NextResponse.json({ error: 'startDate must be YYYY-MM-DD' }, { status: 400 });
    }
    update.start_date = body.startDate;
    nextStartDate = body.startDate;
    needsRecompute = true;
  }
  if (body.notes !== undefined) update.notes = body.notes;
  if (body.status !== undefined) {
    if (!VALID_STATUSES.includes(body.status as GymMembershipStatus)) {
      return NextResponse.json({ error: 'invalid status' }, { status: 400 });
    }
    update.status = body.status;
  }

  if (needsRecompute) {
    // Need current row to fill in whichever field wasn't sent.
    const { data: current, error: readErr } = await supabaseAdmin
      .from('gym_memberships')
      .select('contract_type, start_date')
      .eq('id', id)
      .single();
    if (readErr || !current) {
      return NextResponse.json({ error: 'membership not found' }, { status: 404 });
    }
    const ct = nextContractType ?? (current.contract_type as string);
    const sd = nextStartDate ?? (current.start_date as string);
    const { data: contract, error: ctErr } = await supabaseAdmin
      .from('gym_contract_types')
      .select('months')
      .eq('key', ct)
      .maybeSingle();
    if (ctErr) {
      console.error('Contract type lookup failed:', ctErr);
      return NextResponse.json({ error: 'Failed to update membership' }, { status: 500 });
    }
    if (!contract) {
      return NextResponse.json({ error: 'invalid contractType' }, { status: 400 });
    }
    update.end_date = computeContractEndDate(sd, contract.months);
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'no changes provided' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('gym_memberships')
    .update(update)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ membership: data });
}

// DELETE /api/coach/memberships/[id]
// Hard-deletes a row. Use cancellation (PATCH status=cancelled) for soft delete.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const coach = await requireCoach(request);
  if (isAuthError(coach)) return coach;

  const { id } = await params;
  const { error } = await supabaseAdmin
    .from('gym_memberships')
    .delete()
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
