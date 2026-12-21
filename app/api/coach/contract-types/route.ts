import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireCoach, isAuthError } from '@/lib/auth-api';
import { MAX_CONTRACT_MONTHS } from '@/types/membership';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// GET /api/coach/contract-types — all types, in dropdown order.
export async function GET(request: NextRequest) {
  const coach = await requireCoach(request);
  if (isAuthError(coach)) return coach;

  const { data, error } = await supabaseAdmin
    .from('gym_contract_types')
    .select('key, label, months')
    .order('display_order')
    .order('label');

  if (error) {
    console.error('Contract types fetch failed:', error);
    return NextResponse.json({ error: 'Failed to load contract types' }, { status: 500 });
  }
  return NextResponse.json({ contractTypes: data ?? [] });
}

// POST /api/coach/contract-types — Body: { label, months }
export async function POST(request: NextRequest) {
  const coach = await requireCoach(request);
  if (isAuthError(coach)) return coach;

  const body = (await request.json()) as { label?: unknown; months?: unknown };
  const label = typeof body.label === 'string' ? body.label.trim() : '';
  const months = body.months;

  if (!label) {
    return NextResponse.json({ error: 'Enter a name' }, { status: 400 });
  }
  if (typeof months !== 'number' || !Number.isInteger(months) || months < 1 || months > MAX_CONTRACT_MONTHS) {
    return NextResponse.json({ error: `Months must be between 1 and ${MAX_CONTRACT_MONTHS}` }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('gym_contract_types')
    .insert({ key: `custom_${crypto.randomUUID()}`, label, months })
    .select('key, label, months')
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ error: 'A contract type with this name already exists' }, { status: 409 });
    }
    console.error('Contract type insert failed:', error);
    return NextResponse.json({ error: 'Failed to add contract type' }, { status: 500 });
  }
  return NextResponse.json({ contractType: data });
}
