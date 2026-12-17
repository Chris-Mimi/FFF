'use client';

import { useState } from 'react';
import { AlertTriangle, Check, Clock, Link2, Pause, Pencil, Play, StickyNote, Trash2, X } from 'lucide-react';
import {
  MemberStatus,
  MembershipType,
  ClassType,
  Member,
  MEMBERSHIP_TYPE_LABELS,
  MEMBERSHIP_TYPE_COLORS,
  CLASS_TYPE_LABELS,
  CLASS_TYPE_COLORS,
  getAge,
  formatMemberDate,
  getTrialStatus,
  getEffectivePaymentMethod,
} from '@/types/member';
import { supabase } from '@/lib/supabase';
import { isKidAge } from '@/lib/bookingRules';

/**
 * "Share a card…" — link this member to any other member's 10-card. Loads
 * candidate holders on demand: active members with a card (purchase date, or
 * paying by 10-card — paper cards have no date) who aren't themselves
 * sharing someone else's (no chains).
 */
function ShareCardPicker({ memberId, onPick }: { memberId: string; onPick: (holderId: string) => void }) {
  const [holders, setHolders] = useState<{ id: string; name: string }[] | null>(null);

  const load = async () => {
    const { data, error } = await supabase
      .from('members')
      .select('id, name, display_name')
      .eq('status', 'active')
      // A bought card (purchase date) OR a 10-card payer without one — paper
      // cards have no purchase date in the app (S432: Ludwig/Amalia).
      .or('ten_card_purchase_date.not.is.null,membership_types.cs.{ten_card}')
      .is('ten_card_holder_id', null)
      .neq('id', memberId)
      .order('name');
    if (error) {
      console.error('Failed to load 10-card holders:', error);
      return;
    }
    setHolders((data || []).map(m => ({ id: m.id, name: m.display_name || m.name })));
  };

  if (!holders) {
    return (
      <button
        onClick={load}
        className="px-2 py-1 rounded text-xs font-medium cursor-pointer transition bg-gray-700 text-gray-300 hover:bg-gray-600"
        title="Debit another member's 10-card on this member's bookings (e.g. a couple sharing one card)"
      >
        Share a card…
      </button>
    );
  }
  return (
    <select
      autoFocus
      defaultValue=""
      onChange={e => e.target.value && onPick(e.target.value)}
      onBlur={() => setHolders(null)}
      className="px-2 py-1 bg-gray-700 border border-gray-600 rounded text-xs text-white focus:outline-none focus:border-purple-500"
    >
      <option value="" disabled>Choose card holder…</option>
      {holders.map(h => (
        <option key={h.id} value={h.id}>{h.name}</option>
      ))}
    </select>
  );
}

interface MemberCardProps {
  member: Member;
  activeTab: MemberStatus;
  processingMemberId: string | null;
  unlinkedWhiteboardNames?: string[];
  onApprove: (memberId: string, whiteboardName?: string) => void;
  onReject: (memberId: string, memberName: string) => void;
  onBlock: (memberId: string) => void;
  onUnapprove: (memberId: string) => void;
  onUnblock: (memberId: string) => void;
  onPark: (memberId: string) => void;
  onRestart: (memberId: string) => void;
  onSaveReason: (memberId: string, field: 'park_reason' | 'block_reason' | 'note', reason: string) => Promise<void>;
  onStartTrial: (memberId: string, days?: number) => void;
  onExtendTrial: (memberId: string, days?: number) => void;
  onActivateSubscription: (memberId: string) => void;
  onActivateMonthly: (memberId: string) => void;
  onActivatePermanent: (memberId: string) => void;
  onCancelSubscription: (memberId: string) => void;
  onToggleMembershipType: (memberId: string, type: MembershipType, currentTypes: MembershipType[]) => void;
  onToggleClassType: (memberId: string, type: ClassType, currentClassTypes: ClassType[]) => void;
  onSetGender: (memberId: string, gender: 'M' | 'F' | null) => void;
  onToggleGuardianOnly: (memberId: string, guardianOnly: boolean) => void;
  onSetPaymentMethod: (memberId: string, method: MembershipType | null) => void;
  onSetTenCardHolder: (memberId: string, holderId: string | null) => void;
  onOpenTenCard: (member: Member) => void;
  /** S430: undefined = still loading, null = cleared for all classes, object = Foundations athlete. */
  foundations?: { foundations: number; other: number; openGym: boolean } | null;
  onSetFoundationsCleared?: (memberId: string, cleared: boolean) => void;
  /** S443: let a Foundations athlete book Open Gym. */
  onSetOpenGym?: (memberId: string, openGym: boolean) => void;
}

const FOUNDATIONS_TARGET = 20;

function formatLastAttended(dateStr: string): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const last = new Date(dateStr);
  last.setHours(0, 0, 0, 0);
  const diffMs = today.getTime() - last.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 7) return `${diffDays} days ago`;
  const weeks = Math.floor(diffDays / 7);
  if (diffDays < 30) return weeks === 1 ? '1 week ago' : `${weeks} weeks ago`;
  const months = Math.floor(diffDays / 30);
  return months === 1 ? '1 month ago' : `${months} months ago`;
}

// Inline add/edit for the coach-only park/block reason on Parked/Blocked rows.
function ReasonEditor({
  memberId,
  field,
  label,
  reason,
  colorClass,
  disabled,
  onSave,
}: {
  memberId: string;
  field: 'park_reason' | 'block_reason';
  label: string;
  reason: string | null | undefined;
  colorClass: string;
  disabled: boolean;
  onSave: (memberId: string, field: 'park_reason' | 'block_reason' | 'note', reason: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(reason ?? '');

  const startEdit = () => {
    setValue(reason ?? '');
    setEditing(true);
  };

  const save = async () => {
    setEditing(false);
    if (value.trim() === (reason ?? '').trim()) return; // no change
    await onSave(memberId, field, value.trim());
  };

  if (editing) {
    return (
      <div className="md:col-span-2 flex items-center gap-2">
        <span className="text-gray-400 shrink-0">{label}:</span>
        <input
          type="text"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') setEditing(false);
          }}
          placeholder="Reason (internal note)"
          className="flex-1 min-w-0 rounded border border-gray-600 bg-gray-900 px-2 py-1 text-sm text-white focus:border-teal-500 focus:outline-none"
        />
        <button onClick={save} disabled={disabled} title="Save" className="shrink-0 text-green-400 hover:text-green-300 disabled:opacity-50">
          <Check size={16} />
        </button>
        <button onClick={() => setEditing(false)} title="Cancel" className="shrink-0 text-gray-400 hover:text-gray-200">
          <X size={16} />
        </button>
      </div>
    );
  }

  return (
    <div className="md:col-span-2 flex items-center gap-2">
      <span className="text-gray-400 shrink-0">{label}:</span>
      {reason ? (
        <>
          <span className={`font-medium ${colorClass} truncate`}>{reason}</span>
          <button onClick={startEdit} title="Edit reason" className="shrink-0 text-gray-500 hover:text-gray-300">
            <Pencil size={13} />
          </button>
        </>
      ) : (
        <button onClick={startEdit} className="text-gray-500 hover:text-teal-300 italic">
          + add reason
        </button>
      )}
    </div>
  );
}

/**
 * S438: coach-only free-text note next to the member's name. Hover shows it as a
 * pop-up; click (or tap on a phone) opens the editor. Saving empty deletes it.
 * Stored in coach_member_notes.note (coach RLS only — athletes can't read it).
 */
function MemberNote({
  memberId,
  note,
  disabled,
  onSave,
}: {
  memberId: string;
  note: string | null | undefined;
  disabled: boolean;
  onSave: (memberId: string, field: 'note', reason: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(note ?? '');

  const startEdit = () => {
    setValue(note ?? '');
    setEditing(true);
  };

  const save = async () => {
    setEditing(false);
    if (value.trim() === (note ?? '').trim()) return; // no change
    await onSave(memberId, 'note', value.trim());
  };

  return (
    <span className="relative group inline-flex">
      <button
        onClick={startEdit}
        aria-label={note ? 'Edit note' : 'Add note'}
        title={note ? undefined : 'Add note'}
        className={`p-0.5 rounded transition ${
          note ? 'text-amber-300 hover:text-amber-200' : 'text-gray-600 hover:text-gray-300'
        }`}
      >
        <StickyNote size={15} />
      </button>
      {note && !editing && (
        <span className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-72 max-w-[80vw] whitespace-pre-wrap rounded-lg border border-amber-500/40 bg-gray-900 p-2.5 text-xs font-normal text-gray-100 shadow-xl group-hover:block">
          {note}
        </span>
      )}
      {editing && (
        <span className="absolute left-0 top-full z-30 mt-1 block w-80 max-w-[85vw] rounded-lg border border-gray-600 bg-gray-900 p-2 shadow-xl">
          <textarea
            autoFocus
            rows={5}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditing(false);
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save();
            }}
            placeholder="Where they came from, plans, when they're back…"
            className="block w-full resize-y rounded border border-gray-600 bg-gray-800 px-2 py-1 text-sm font-normal text-white focus:border-teal-500 focus:outline-none"
          />
          <span className="mt-1.5 flex items-center justify-end gap-2">
            <button onClick={() => setEditing(false)} className="px-2 py-1 text-xs text-gray-300 hover:text-white">
              Cancel
            </button>
            <button
              onClick={save}
              disabled={disabled}
              className="rounded bg-teal-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50"
            >
              Save
            </button>
          </span>
        </span>
      )}
    </span>
  );
}

export default function MemberCard({
  member,
  activeTab,
  processingMemberId,
  unlinkedWhiteboardNames = [],
  onApprove,
  onReject,
  onBlock,
  onUnapprove,
  onUnblock,
  onPark,
  onRestart,
  onSaveReason,
  onStartTrial,
  onExtendTrial,
  onActivateSubscription,
  onActivateMonthly,
  onActivatePermanent,
  onCancelSubscription,
  onToggleMembershipType,
  onToggleClassType,
  onSetGender,
  onToggleGuardianOnly,
  onSetPaymentMethod,
  onSetTenCardHolder,
  onOpenTenCard,
  foundations,
  onSetFoundationsCleared,
  onSetOpenGym,
}: MemberCardProps) {
  const [selectedWhiteboardName, setSelectedWhiteboardName] = useState<string>('');
  const hasMembershipType = (member.membership_types?.length ?? 0) > 0;

  return (
    <div className="bg-gray-800 rounded-lg p-3 border border-gray-700 hover:border-gray-600 transition-colors duration-200">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <h3 className="text-base font-semibold text-white">
              {member.display_name || member.name}
              {(() => {
                const age = getAge(member.date_of_birth);
                return age !== null ? <span className="ml-1.5 text-xs font-normal text-gray-400">(age {age})</span> : null;
              })()}
            </h3>
            <MemberNote
              memberId={member.id}
              note={member.coach_note}
              disabled={processingMemberId === member.id}
              onSave={onSaveReason}
            />
            {activeTab === 'at-risk' && (
              <span className="px-1.5 py-0.5 bg-orange-500/20 text-orange-300 text-xs rounded-full flex items-center gap-1">
                <AlertTriangle size={10} />
                At-Risk
              </span>
            )}
            {member.account_type === 'family_member' && (
              <span className="px-1.5 py-0.5 bg-purple-500/20 text-purple-300 text-xs rounded-full">
                {member.primary_member_name ? `Family of ${member.primary_member_name}` : 'Family'}
              </span>
            )}
            {member.guardian_only && (
              <span className="px-1.5 py-0.5 bg-amber-500/20 text-amber-300 text-xs rounded-full">
                Guardian
              </span>
            )}
            {!member.guardian_only && (member.family_member_count ?? 0) > 0 && (
              <span
                className="px-1.5 py-0.5 bg-amber-500/10 text-amber-200 text-xs rounded-full border border-amber-500/30"
                title={`Trains AND has ${member.family_member_count} family member${member.family_member_count === 1 ? '' : 's'} linked to this account`}
              >
                Parent
              </span>
            )}
            {/* Sharer (kid on a parent's shared card): show the shared balance + own
                usage. The card itself is managed on the holder's profile, so this is
                an info chip, not a button. */}
            {member.membership_types?.includes('ten_card') && member.ten_card_holder_id && (() => {
              const used = member.shared_card_used ?? 0;
              const total = member.shared_card_total ?? 10;
              const own = member.own_ten_card_used ?? 0;
              const holderName = member.shared_card_holder_name || 'family';
              return (
                <span
                  className={`px-2 py-0.5 rounded text-xs font-medium flex items-center gap-1 ${
                    used >= total - 1 ? 'bg-red-600 text-white' : 'bg-purple-600 text-white'
                  }`}
                  title={`Shares ${holderName}'s 10-card — ${used}/${total} used by the family; ${member.display_name || member.name} has used ${own}. Manage the card on ${holderName}'s profile.`}
                >
                  <Link2 size={11} />
                  {used}/{total} · used {own}
                </span>
              );
            })()}
            {member.membership_types?.includes('ten_card') && !member.ten_card_holder_id && (() => {
              const counter = member.ten_card_sessions_used || 0;
              const past = member.past_ten_card_bookings || 0;
              const upcoming = member.upcoming_ten_card_bookings || 0;
              const total = member.ten_card_total ?? 10;
              const offset = member.ten_card_sessions_used_offset || 0;
              const actual = past + upcoming;
              const diff = counter - actual;
              // Trigger formula is `counter = offset + bookings_count`. If diff
              // equals offset, the coach's manual override is fully reconciled.
              // If diff !== offset, something has drifted (booking flags out of
              // sync, RLS-hidden rows, etc.) and the counter needs a Recalc.
              const isManualOverride = offset !== 0 && diff === offset;
              const isDrift = diff !== offset;
              const display = isManualOverride
                ? `${counter}/${total}`
                : isDrift
                  ? `${counter}/${total}`
                  : upcoming > 0
                    ? `${past}+${upcoming}/${total}`
                    : `${counter}/${total}`;
              const tooltip = isManualOverride
                ? `10-card: ${counter}/${total} used. ${actual} from recorded bookings (${past} past + ${upcoming} upcoming) + ${offset} manual session${offset === 1 ? '' : 's'} (e.g. pre-app). Click to manage.`
                : isDrift
                  ? diff > offset
                    ? `10-card: counter shows ${counter}/${total} but recorded bookings + manual override total ${actual + offset} (${past} past + ${upcoming} upcoming${offset !== 0 ? ` + ${offset} manual` : ''}) — counter is higher than expected, may need Recalc. Click to manage.`
                    : `10-card: counter shows ${counter}/${total} but recorded bookings + manual override total ${actual + offset} (${past} past + ${upcoming} upcoming${offset !== 0 ? ` + ${offset} manual` : ''}) — counter is lower than expected, may need Recalc. Click to manage.`
                  : upcoming > 0
                    ? `10-card: ${past} past + ${upcoming} upcoming = ${counter}/${total}. Click to manage.`
                    : `10-card: ${counter}/${total} sessions claimed. Click to manage.`;
              return (
                <button
                  onClick={() => onOpenTenCard(member)}
                  className={`px-2 py-0.5 rounded text-xs font-medium transition cursor-pointer flex items-center gap-1 ${
                    counter >= total - 1
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-purple-600 text-white hover:bg-purple-700'
                  }`}
                  title={tooltip}
                >
                  <span>{display}</span>
                  {counter > total && (
                    <span className="font-bold">· +{counter - total} over</span>
                  )}
                  {isManualOverride && (
                    <span className="px-1 rounded bg-amber-300/90 text-amber-900 text-[9px] font-bold leading-none" aria-label={`manual override: ${offset} session${offset === 1 ? '' : 's'}`}>
                      M
                    </span>
                  )}
                  {isDrift && <span className="text-amber-300" aria-label="counter drift">⚠</span>}
                </button>
              );
            })()}
            {/* S436: no purchase date = 10-card not paid yet. Flag only, never blocks. */}
            {member.membership_types?.includes('ten_card') && !member.ten_card_holder_id && !member.ten_card_purchase_date && (
              <button
                onClick={() => onOpenTenCard(member)}
                className="px-2 py-0.5 rounded text-xs font-bold transition cursor-pointer bg-red-600 text-white hover:bg-red-700"
                title="10-card not paid yet — no purchase date. Collect payment, then enter the purchase date here."
              >
                € unpaid
              </button>
            )}
            {member.membership_types?.includes('wellpass') && (
              <button
                onClick={() => onOpenTenCard(member)}
                className="px-2 py-0.5 rounded text-xs font-medium transition cursor-pointer bg-orange-600 text-white hover:bg-orange-700"
                title="Manage Wellpass"
              >
                Wp
              </button>
            )}
            {member.membership_types?.includes('member') && (
              <button
                onClick={() => onOpenTenCard(member)}
                className="px-2 py-0.5 rounded text-xs font-medium transition cursor-pointer bg-blue-600 text-white hover:bg-blue-700"
                title="Manage Membership"
              >
                Mb
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-gray-400">Email:</span>{' '}
              <span className="text-white">{member.email}</span>
            </div>
            <div>
              <span className="text-gray-400">Phone:</span>{' '}
              <span className={member.phone ? 'text-white' : 'text-gray-600'}>{member.phone || '—'}</span>
              {member.athlete_subscription_start && member.athlete_subscription_status === 'active' && (
                <>
                  <span className="text-gray-600 mx-1">|</span>
                  <span className="text-gray-400">Subscribed:</span>{' '}
                  <span className="text-green-400">{formatMemberDate(member.athlete_subscription_start)}</span>
                </>
              )}
            </div>
            <div>
              <span className="text-gray-400">Registered:</span>{' '}
              <span className="text-white">{formatMemberDate(member.created_at)}</span>
            </div>
            {activeTab === 'parked' && (
              <ReasonEditor
                memberId={member.id}
                field="park_reason"
                label="Parked reason"
                reason={member.park_reason}
                colorClass="text-amber-300"
                disabled={processingMemberId === member.id}
                onSave={onSaveReason}
              />
            )}
            {activeTab === 'blocked' && (
              <ReasonEditor
                memberId={member.id}
                field="block_reason"
                label="Block reason"
                reason={member.block_reason}
                colorClass="text-red-300"
                disabled={processingMemberId === member.id}
                onSave={onSaveReason}
              />
            )}
            {activeTab === 'active' && (
              <>
                <div>
                  <span className="text-gray-400">Attendance:</span>{' '}
                  <span className="font-medium text-white">
                    {member.attendance_count}x
                  </span>
                </div>
                <div>
                  <span className="text-gray-400">Athlete App:</span>{' '}
                  <span className={`font-medium ${
                    member.athlete_subscription_status === 'active' ? 'text-green-400' :
                    member.athlete_subscription_status === 'trial' ? 'text-teal-400' :
                    member.athlete_subscription_status === 'past_due' ? 'text-amber-400' :
                    member.athlete_subscription_status === 'expired' ? 'text-red-400' :
                    'text-gray-500'
                  }`}>
                    {getTrialStatus(member)}
                  </span>
                </div>
              </>
            )}
            {activeTab === 'at-risk' && (
              <div className="md:col-span-2">
                <span className="text-gray-400">Last attended:</span>{' '}
                <span className="font-medium text-orange-400">
                  {member.last_attendance_date
                    ? formatLastAttended(member.last_attendance_date)
                    : 'Never attended'}
                </span>
              </div>
            )}
          </div>

          {/* Membership Type Checkboxes */}
          <div className="flex gap-2 mt-2 flex-wrap">
            {(Object.keys(MEMBERSHIP_TYPE_LABELS) as MembershipType[]).map(type => {
              const isChecked = member.membership_types?.includes(type) || false;
              return (
                <label
                  key={type}
                  className={`flex items-center gap-1 px-2 py-1 rounded text-xs cursor-pointer transition ${
                    isChecked
                      ? MEMBERSHIP_TYPE_COLORS[type].active
                      : MEMBERSHIP_TYPE_COLORS[type].inactive
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => onToggleMembershipType(member.id, type, member.membership_types || [])}
                    className="w-3 h-3 rounded"
                  />
                  <span>{MEMBERSHIP_TYPE_LABELS[type]}</span>
                </label>
              );
            })}
          </div>

          {/* S430: Foundations clearance. Foundations athletes can only book Foundations
              (+ types ticked on Booking Rules); clearing is always the coach's decision. */}
          {foundations !== undefined && onSetFoundationsCleared && !isKidAge(member.date_of_birth) && (
            <div className="flex gap-2 mt-2 items-center flex-wrap">
              {foundations ? (
                <>
                  <span
                    className={`px-2 py-1 rounded text-xs font-medium ${
                      foundations.foundations >= FOUNDATIONS_TARGET ? 'bg-green-700 text-white' : 'bg-amber-700 text-white'
                    }`}
                    title="Attended sessions so far (Foundations classes / all other classes)"
                  >
                    Foundations {foundations.foundations}/{FOUNDATIONS_TARGET}
                    {foundations.other > 0 && ` · ${foundations.other} other`}
                    {foundations.foundations >= FOUNDATIONS_TARGET && ' · ready for review'}
                  </span>
                  <button
                    onClick={() => onSetFoundationsCleared(member.id, true)}
                    className="px-2 py-1 rounded text-xs font-medium bg-gray-700 text-gray-300 hover:bg-green-700 hover:text-white transition"
                  >
                    Clear for all classes
                  </button>
                  {onSetOpenGym && (
                    <button
                      onClick={() => onSetOpenGym(member.id, !foundations.openGym)}
                      className={`px-2 py-1 rounded text-xs font-medium transition ${
                        foundations.openGym
                          ? 'bg-green-700 text-white hover:bg-gray-700 hover:text-gray-300'
                          : 'bg-gray-700 text-gray-300 hover:bg-green-700 hover:text-white'
                      }`}
                      title={foundations.openGym
                        ? 'This Foundations athlete may book Open Gym. Click to remove.'
                        : 'Foundations athletes can\'t book Open Gym. Click to allow this athlete.'}
                    >
                      {foundations.openGym ? 'Open Gym ✓' : 'Allow Open Gym'}
                    </button>
                  )}
                </>
              ) : (
                <button
                  onClick={() => onSetFoundationsCleared(member.id, false)}
                  className="text-[11px] text-gray-500 hover:text-amber-400 transition"
                  title="Cleared for all classes. Click to make this athlete a Foundations athlete again."
                >
                  All classes ✓ · back to Foundations
                </button>
              )}
            </div>
          )}

          {/* Primary payment method radio — only when member has 2+ membership types.
              Disambiguates which one debits on self-bookings (e.g., Miriam has both
              Wellpass and 10-Card; Wellpass for self, 10-Card for kids). */}
          {(member.membership_types?.length ?? 0) > 1 && (
            <div className="flex gap-2 mt-2 items-center flex-wrap">
              <span className="text-xs text-gray-400 font-medium">Pay with:</span>
              {(member.membership_types || []).map(type => (
                <button
                  key={type}
                  onClick={() => onSetPaymentMethod(member.id, type)}
                  className={`px-2 py-1 rounded text-xs font-medium cursor-pointer transition ${
                    member.primary_payment_method === type
                      ? MEMBERSHIP_TYPE_COLORS[type].active
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  {MEMBERSHIP_TYPE_LABELS[type]}
                </button>
              ))}
              {!member.primary_payment_method && (
                <span className="text-[10px] text-amber-400">Pick one to disambiguate self-bookings</span>
              )}
            </div>
          )}

          {/* 10-card holder toggle — only for family members whose effective payment method
              is ten_card. Lets coach mark "this kid shares the parent's 10-card" (e.g., Miriam's
              three kids on one card). When off, the kid debits their own 10-card.
              Hidden for 'member'/'wellpass'/etc. family members where 10-card sharing is irrelevant. */}
          {getEffectivePaymentMethod(member) === 'ten_card' && (() => {
            const hasPrimary = member.account_type === 'family_member' && member.primary_member_id && member.primary_member_name;
            // Linked to someone other than the family primary (e.g. Gloria + Torben
            // Stoffer, two separate logins sharing one card — S415).
            const otherHolder = member.ten_card_holder_id && member.ten_card_holder_id !== member.primary_member_id;
            const chip = (active: boolean) => `px-2 py-1 rounded text-xs font-medium cursor-pointer transition ${
              active ? 'bg-purple-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`;
            return (
              <div className="flex gap-2 mt-2 items-center flex-wrap">
                <span className="text-xs text-gray-400 font-medium">10-card debits:</span>
                <button
                  onClick={() => onSetTenCardHolder(member.id, null)}
                  className={chip(!member.ten_card_holder_id)}
                  title="This member's own 10-card is debited on their bookings"
                >
                  Own card
                </button>
                {hasPrimary && (
                  <button
                    onClick={() => onSetTenCardHolder(member.id, member.primary_member_id!)}
                    className={chip(member.ten_card_holder_id === member.primary_member_id)}
                    title={`${member.primary_member_name}'s 10-card is debited on this member's bookings`}
                  >
                    {member.primary_member_name}&apos;s card
                  </button>
                )}
                {otherHolder && (
                  <span className={chip(true)} title="This member's bookings are debited from another member's 10-card">
                    {member.shared_card_holder_name || 'Shared'}&apos;s card
                  </span>
                )}
                <ShareCardPicker memberId={member.id} onPick={holderId => onSetTenCardHolder(member.id, holderId)} />
              </div>
            );
          })()}

          {/* Gender Toggle */}
          <div className="flex gap-2 mt-2 items-center">
            <span className="text-xs text-gray-400 font-medium">Gender:</span>
            {(['M', 'F'] as const).map(g => (
              <button
                key={g}
                onClick={() => onSetGender(member.id, member.gender === g ? null : g)}
                className={`px-2 py-1 rounded text-xs font-medium cursor-pointer transition ${
                  member.gender === g
                    ? g === 'M' ? 'bg-blue-200 text-blue-800' : 'bg-pink-200 text-pink-800'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
              >
                {g}
              </button>
            ))}
            {member.account_type === 'primary' && (
              <button
                onClick={() => onToggleGuardianOnly(member.id, !member.guardian_only)}
                className={`ml-2 px-2 py-1 rounded text-xs font-medium cursor-pointer transition ${
                  member.guardian_only
                    ? 'bg-amber-500 text-white hover:bg-amber-600'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
                title="Guardian-only accounts don't train and are excluded from At-Risk"
              >
                Guardian only
              </button>
            )}
          </div>

          {/* Class Type Buttons (only for kids <16) */}
          {(() => {
            const age = getAge(member.date_of_birth);
            return age !== null && age < 16;
          })() && (
            <div className="flex gap-2 mt-2 flex-wrap">
              <span className="text-xs text-gray-400 font-medium self-center">Class:</span>
              {(Object.keys(CLASS_TYPE_LABELS) as ClassType[]).map(type => {
                const isSelected = member.class_types?.includes(type) || false;
                return (
                  <button
                    key={type}
                    onClick={() => onToggleClassType(member.id, type, member.class_types || [])}
                    className={`px-2 py-1 rounded text-xs font-medium cursor-pointer transition ${
                      isSelected
                        ? CLASS_TYPE_COLORS[type].active
                        : CLASS_TYPE_COLORS[type].inactive
                    }`}
                  >
                    {CLASS_TYPE_LABELS[type]}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Actions */}
        {activeTab === 'pending' && (
          <div className="flex flex-col gap-2 ml-3 items-end">
            {unlinkedWhiteboardNames.length > 0 && (
              <select
                value={selectedWhiteboardName}
                onChange={(e) => setSelectedWhiteboardName(e.target.value)}
                className="w-full px-2 py-1.5 bg-gray-700 border border-gray-600 rounded-lg text-sm text-white focus:ring-2 focus:ring-teal-500 focus:border-transparent"
              >
                <option value="">Whiteboard name...</option>
                {unlinkedWhiteboardNames.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            )}
            {!hasMembershipType && (
              <span className="text-[10px] text-amber-400">Select Mb, Wp, or 10-Card first</span>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => onApprove(member.id, selectedWhiteboardName || undefined)}
                disabled={processingMemberId === member.id || !hasMembershipType}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-500 hover:bg-teal-600 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg transition-colors duration-200 text-sm"
                title={hasMembershipType ? 'Approve member' : 'Select a membership type first'}
              >
                <Check size={16} />
                Approve
              </button>
              <button
                onClick={() => onBlock(member.id)}
                disabled={processingMemberId === member.id}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg transition-colors duration-200 text-sm"
              >
                <X size={16} />
                Block
              </button>
              <button
                onClick={() => onReject(member.id, member.display_name || member.name || member.email)}
                disabled={processingMemberId === member.id}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-700 hover:bg-red-700 disabled:bg-gray-800 disabled:cursor-not-allowed text-gray-300 hover:text-white rounded-lg transition-colors duration-200 text-sm"
                title="Permanently delete this pending registration"
              >
                <Trash2 size={16} />
                Reject
              </button>
            </div>
          </div>
        )}
        {activeTab === 'active' && (
          <div className="flex flex-col gap-2 ml-3">
            <div className="flex gap-2">
              <button
                onClick={() => onUnapprove(member.id)}
                disabled={processingMemberId === member.id}
                className="flex items-center gap-1 px-2 py-1 bg-gray-700 hover:bg-gray-600 disabled:bg-gray-800 disabled:cursor-not-allowed text-orange-400 hover:text-orange-300 rounded transition-colors duration-200 text-xs"
                title="Move back to pending"
              >
                <Clock size={12} />
                Unapprove
              </button>
              <button
                onClick={() => onPark(member.id)}
                disabled={processingMemberId === member.id}
                className="flex items-center gap-1 px-2 py-1 bg-gray-700 hover:bg-gray-600 disabled:bg-gray-800 disabled:cursor-not-allowed text-amber-400 hover:text-amber-300 rounded transition-colors duration-200 text-xs"
                title="Park — hide from lists until restarted (booking access unaffected)"
              >
                <Pause size={12} />
                Park
              </button>
            </div>

            {/* Athlete Subscription Management */}
            {member.account_type === 'primary' && (() => {
              const hasTierType = (member.membership_types?.length ?? 0) > 0;
              return (
                <div className="flex flex-col gap-1 pt-1 border-t border-gray-700">
                  <div className="flex gap-2">
                    {(!member.athlete_subscription_status || member.athlete_subscription_status === 'expired') && (
                      <button
                        onClick={() => onStartTrial(member.id, 30)}
                        disabled={processingMemberId === member.id}
                        className="flex items-center gap-1 px-2 py-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-800 disabled:cursor-not-allowed text-white rounded transition-colors duration-200 text-xs"
                        title="Start 30-day athlete trial"
                      >
                        Start Trial
                      </button>
                    )}
                    {member.athlete_subscription_status === 'trial' && (
                      <button
                        onClick={() => onExtendTrial(member.id, 30)}
                        disabled={processingMemberId === member.id}
                        className="flex items-center gap-1 px-2 py-1 bg-teal-600 hover:bg-teal-700 disabled:bg-gray-800 disabled:cursor-not-allowed text-white rounded transition-colors duration-200 text-xs"
                        title="Add 30 days to trial"
                      >
                        +30d Trial
                      </button>
                    )}
                    {(member.athlete_subscription_status === 'trial' || member.athlete_subscription_status === 'expired') && (
                      <>
                        <button
                          onClick={() => onActivateMonthly(member.id)}
                          disabled={processingMemberId === member.id || !hasTierType}
                          className="flex items-center gap-1 px-2 py-1 bg-lime-600 hover:bg-lime-700 disabled:bg-gray-800 disabled:cursor-not-allowed text-white rounded transition-colors duration-200 text-xs"
                          title={hasTierType ? 'Activate 30-day subscription (cash payment, monthly)' : 'Tick a membership type first'}
                        >
                          <Check size={12} />
                          30d
                        </button>
                        <button
                          onClick={() => onActivateSubscription(member.id)}
                          disabled={processingMemberId === member.id || !hasTierType}
                          className="flex items-center gap-1 px-2 py-1 bg-green-600 hover:bg-green-700 disabled:bg-gray-800 disabled:cursor-not-allowed text-white rounded transition-colors duration-200 text-xs"
                          title={hasTierType ? 'Activate 1-year subscription (cash payment)' : 'Tick a membership type first'}
                        >
                          <Check size={12} />
                          1yr
                        </button>
                        <button
                          onClick={() => onActivatePermanent(member.id)}
                          disabled={processingMemberId === member.id || !hasTierType}
                          className="flex items-center gap-1 px-2 py-1 bg-emerald-700 hover:bg-emerald-800 disabled:bg-gray-800 disabled:cursor-not-allowed text-white rounded transition-colors duration-200 text-xs"
                          title={hasTierType ? 'Activate permanent subscription (no expiry)' : 'Tick a membership type first'}
                        >
                          ∞
                        </button>
                      </>
                    )}
                    {member.athlete_subscription_status === 'active' && (
                      <button
                        onClick={() => onCancelSubscription(member.id)}
                        disabled={processingMemberId === member.id}
                        className="flex items-center gap-1 px-2 py-1 bg-red-600 hover:bg-red-700 disabled:bg-gray-800 disabled:cursor-not-allowed text-white rounded transition-colors duration-200 text-xs"
                        title="Cancel subscription"
                      >
                        <X size={12} />
                        Cancel Sub
                      </button>
                    )}
                  </div>
                  {!hasTierType && (member.athlete_subscription_status === 'trial' || member.athlete_subscription_status === 'expired') && (
                    <span className="text-[10px] text-amber-400">Tick a membership type first</span>
                  )}
                </div>
              );
            })()}
          </div>
        )}
        {activeTab === 'blocked' && (
          <div className="flex gap-2 ml-3">
            <button
              onClick={() => onUnblock(member.id)}
              disabled={processingMemberId === member.id}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500 hover:bg-green-600 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg transition-colors duration-200 text-sm"
            >
              <Check size={16} />
              Unblock
            </button>
          </div>
        )}
        {activeTab === 'parked' && (
          <div className="flex gap-2 ml-3">
            <button
              onClick={() => onRestart(member.id)}
              disabled={processingMemberId === member.id}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500 hover:bg-green-600 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg transition-colors duration-200 text-sm"
              title="Restart — return to the active lists"
            >
              <Play size={16} />
              Restart
            </button>
            <button
              onClick={() => onBlock(member.id)}
              disabled={processingMemberId === member.id}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg transition-colors duration-200 text-sm"
              title="Block — revoke booking/login access"
            >
              <X size={16} />
              Block
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
