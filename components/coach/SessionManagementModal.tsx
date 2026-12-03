'use client';

import { useEffect, useState } from 'react';
import { Eye, EyeOff, Link2, Lock, RotateCcw, Trash2, Unlock, X, ShieldOff, Shield } from 'lucide-react';
import { useSessionDetails } from '@/hooks/coach/useSessionDetails';
import { useSessionEditing } from '@/hooks/coach/useSessionEditing';
import { useBookingManagement } from '@/hooks/coach/useBookingManagement';
import SessionInfoPanel from './SessionInfoPanel';
import ManualBookingPanel from './ManualBookingPanel';
import BookingListItem from './BookingListItem';
import { FocusTrap } from '@/components/ui/FocusTrap';
import { isKidAge } from '@/lib/bookingRules';

interface SessionManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string;
  workoutDate: string;
  onSessionUpdated: () => void;
}

export default function SessionManagementModal({
  isOpen,
  onClose,
  sessionId,
  workoutDate,
  onSessionUpdated,
}: SessionManagementModalProps) {
  // Modal drag/resize state
  const [modalPos, setModalPos] = useState({ top: 100, left: 100 });
  const [modalSize, setModalSize] = useState({ width: 600, height: 700 });
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const [resizeCorner, setResizeCorner] = useState<'nw' | 'ne' | 'sw' | 'se' | null>(null);

  // Mobile detection
  const [isMobile, setIsMobile] = useState(false);

  // Which trial_name (if any) currently has the "link to member" picker open
  const [linkingTrial, setLinkingTrial] = useState<string | null>(null);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Use extracted hooks
  const sessionDetails = useSessionDetails(sessionId, isOpen);

  const sessionEditing = useSessionEditing({
    sessionId,
    session: sessionDetails.session,
    bookings: sessionDetails.bookings,
    newCapacity: sessionDetails.newCapacity,
    newTime: sessionDetails.newTime,
    onRefresh: sessionDetails.fetchSessionDetails,
    onSessionUpdated,
  });

  const bookingManagement = useBookingManagement({
    sessionId,
    bookings: sessionDetails.bookings,
    availableMembers: sessionDetails.availableMembers,
    capacity: sessionDetails.session?.capacity || 0,
    trialNames: sessionDetails.session?.trial_names || [],
    dropInNames: sessionDetails.session?.drop_in_names || [],
    onRefresh: sessionDetails.fetchSessionDetails,
    onSessionUpdated,
  });

  // Filter bookings by status. OG bookings are still status='confirmed' — they show in the
  // confirmed list but don't count toward capacity.
  const confirmedBookings = sessionDetails.bookings.filter(b => b.status === 'confirmed');
  // Map of trial_name → linked member display name, so the trial chip can show
  // a "✓ linked to X" indicator (S351).
  const linkedTrialNames = new Map<string, string>();
  for (const b of confirmedBookings) {
    if (b.is_trial && b.linked_trial_name) {
      const memberName = b.member?.display_name || b.member?.name || 'member';
      linkedTrialNames.set(b.linked_trial_name, memberName);
    }
  }
  // is_trial bookings shadow a trial_names entry — exclude from capacity count
  // (the trial_names entry already counts).
  const nonOgConfirmedCount = confirmedBookings.filter(b => !b.is_og && !b.is_trial).length;
  const ogCount = confirmedBookings.filter(b => b.is_og).length;
  const waitlistBookings = sessionDetails.bookings.filter(b => b.status === 'waitlist');
  const noShowBookings = sessionDetails.bookings.filter(b => b.status === 'no_show');
  const lateCancelBookings = sessionDetails.bookings.filter(b => b.status === 'late_cancel');
  const cancelledBookings = sessionDetails.bookings
    .filter(b => b.status === 'cancelled')
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  // Modal drag handlers
  const handleDragStart = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.resize-handle')) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - modalPos.left, y: e.clientY - modalPos.top });
  };

  const handleDragMove = (e: MouseEvent) => {
    if (isDragging) {
      setModalPos({
        left: Math.max(0, e.clientX - dragStart.x),
        top: Math.max(0, e.clientY - dragStart.y),
      });
    }
  };

  const handleDragEnd = () => {
    setIsDragging(false);
  };

  // Modal resize handlers
  const handleResizeStart = (e: React.MouseEvent, corner: 'nw' | 'ne' | 'sw' | 'se') => {
    e.stopPropagation();
    setIsResizing(true);
    setResizeCorner(corner);
    setResizeStart({
      x: e.clientX,
      y: e.clientY,
      width: modalSize.width,
      height: modalSize.height,
    });
  };

  const handleResizeMove = (e: MouseEvent) => {
    if (!isResizing || !resizeCorner) return;

    const deltaX = e.clientX - resizeStart.x;
    const deltaY = e.clientY - resizeStart.y;

    let newWidth = modalSize.width;
    let newHeight = modalSize.height;
    let newLeft = modalPos.left;
    let newTop = modalPos.top;

    if (resizeCorner.includes('e')) {
      newWidth = Math.max(400, resizeStart.width + deltaX);
    }
    if (resizeCorner.includes('w')) {
      const potentialWidth = resizeStart.width - deltaX;
      if (potentialWidth >= 400) {
        newWidth = potentialWidth;
        newLeft = modalPos.left + deltaX;
      }
    }
    if (resizeCorner.includes('s')) {
      newHeight = Math.max(500, resizeStart.height + deltaY);
    }
    if (resizeCorner.includes('n')) {
      const potentialHeight = resizeStart.height - deltaY;
      if (potentialHeight >= 500) {
        newHeight = potentialHeight;
        newTop = modalPos.top + deltaY;
      }
    }

    setModalSize({ width: newWidth, height: newHeight });
    setModalPos({ left: newLeft, top: newTop });
  };

  const handleResizeEnd = () => {
    setIsResizing(false);
    setResizeCorner(null);
  };

  // Event listeners for drag/resize
  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleDragMove);
      window.addEventListener('mouseup', handleDragEnd);
      return () => {
        window.removeEventListener('mousemove', handleDragMove);
        window.removeEventListener('mouseup', handleDragEnd);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDragging]);

  useEffect(() => {
    if (isResizing) {
      window.addEventListener('mousemove', handleResizeMove);
      window.addEventListener('mouseup', handleResizeEnd);
      return () => {
        window.removeEventListener('mousemove', handleResizeMove);
        window.removeEventListener('mouseup', handleResizeEnd);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isResizing]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <FocusTrap>
    <>
      {/* Overlay */}
      <div className='fixed inset-0 bg-black/30 z-40' />

      {/* Floating Modal */}
      <div
        className={`fixed bg-white shadow-2xl flex flex-col z-50 ${
          isMobile ? 'inset-0' : 'rounded-lg'
        }`}
        style={isMobile ? undefined : {
          left: `${modalPos.left}px`,
          top: `${modalPos.top}px`,
          width: `${modalSize.width}px`,
          height: `${modalSize.height}px`,
        }}
      >
        {/* Resize Handles (desktop only) */}
        {!isMobile && (
          <>
            <div
              className='resize-handle absolute top-0 left-0 w-4 h-4 cursor-nw-resize'
              onMouseDown={e => handleResizeStart(e, 'nw')}
            />
            <div
              className='resize-handle absolute top-0 right-0 w-4 h-4 cursor-ne-resize'
              onMouseDown={e => handleResizeStart(e, 'ne')}
            />
            <div
              className='resize-handle absolute bottom-0 left-0 w-4 h-4 cursor-sw-resize'
              onMouseDown={e => handleResizeStart(e, 'sw')}
            />
            <div
              className='resize-handle absolute bottom-0 right-0 w-4 h-4 cursor-se-resize'
              onMouseDown={e => handleResizeStart(e, 'se')}
            />
          </>
        )}

        {/* Header */}
        <div
          className={`bg-[#178da6] text-white p-3 flex justify-between items-center ${
            isMobile ? '' : 'rounded-t-lg cursor-move'
          }`}
          onMouseDown={isMobile ? undefined : handleDragStart}
        >
          <h2 className='text-lg font-bold'>Session Management</h2>
          <button
            onClick={onClose}
            className='hover:bg-[#14758c] p-2 rounded transition min-w-[44px] min-h-[44px] flex items-center justify-center'
            title='Close'
            aria-label='Close'
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className='flex-1 overflow-y-auto p-4'>
          {sessionDetails.loading ? (
            <div className='flex items-center justify-center h-full'>
              <div className='text-gray-500'>Loading...</div>
            </div>
          ) : sessionDetails.session ? (
            <div className='space-y-6'>
              {/* Session Info */}
              <SessionInfoPanel
                session={sessionDetails.session}
                workoutDate={workoutDate}
                editingCapacity={sessionEditing.editingCapacity}
                editingTime={sessionEditing.editingTime}
                newCapacity={sessionDetails.newCapacity}
                newTime={sessionDetails.newTime}
                onCapacityEdit={sessionEditing.setEditingCapacity}
                onTimeEdit={sessionEditing.setEditingTime}
                onCapacityChange={sessionDetails.setNewCapacity}
                onTimeChange={sessionDetails.setNewTime}
                onUpdateCapacity={sessionEditing.handleUpdateCapacity}
                onUpdateTime={sessionEditing.handleUpdateTime}
              />

              {/* Manual Booking */}
              <ManualBookingPanel
                key={sessionDetails.session.id}
                availableMembers={sessionDetails.availableMembers}
                selectedMemberId={bookingManagement.selectedMemberId}
                onMemberSelect={bookingManagement.setSelectedMemberId}
                onAddMember={bookingManagement.handleManualBooking}
                onAddTrialAthlete={bookingManagement.handleAddTrialAthlete}
                onAddDropIn={bookingManagement.handleAddDropIn}
                isLoading={bookingManagement.addingMember}
                capacity={sessionDetails.session.capacity}
                confirmedCount={nonOgConfirmedCount}
                trialCount={(sessionDetails.session.trial_names || []).length}
                dropInCount={(sessionDetails.session.drop_in_names || []).length}
                isSessionActive={sessionDetails.session.status !== 'cancelled'}
                isKidsClass={/kids|turnen/i.test(sessionDetails.session.workout_type || '')}
              />

              {/* Trial Athletes */}
              {(sessionDetails.session.trial_names || []).length > 0 && (
                <div>
                  <h3 className='text-base font-semibold text-gray-800 mb-2'>
                    Trial Athletes ({sessionDetails.session.trial_names.length})
                  </h3>
                  <div className='flex flex-col gap-2'>
                    {sessionDetails.session.trial_names.map(name => {
                      const linkedTo = linkedTrialNames.get(name);
                      const isLinked = Boolean(linkedTo);
                      return (
                      <div key={name} className='flex flex-col gap-1'>
                        <div className='inline-flex items-center gap-1.5 bg-amber-100 text-amber-800 text-sm font-medium px-2.5 py-1 rounded-full border border-amber-200 self-start'>
                          {name}
                          {isLinked && (
                            <span
                              className='inline-flex items-center gap-0.5 text-[10px] text-emerald-700 bg-emerald-100 border border-emerald-300 px-1 py-0.5 rounded'
                              title={`Linked to ${linkedTo}`}
                            >
                              <Link2 size={9} /> linked
                            </span>
                          )}
                          {!isLinked && (
                            <button
                              type='button'
                              onClick={() => setLinkingTrial(linkingTrial === name ? null : name)}
                              className='hover:bg-amber-200 rounded-full w-4 h-4 flex items-center justify-center'
                              title={`Link ${name} to a registered member`}
                              aria-label={`Link ${name} to a registered member`}
                            >
                              <Link2 size={12} />
                            </button>
                          )}
                          <button
                            type='button'
                            onClick={() => bookingManagement.handleRemoveTrialAthlete(name)}
                            className='hover:bg-amber-200 rounded-full w-4 h-4 flex items-center justify-center'
                            title={`Remove ${name}`}
                            aria-label={`Remove ${name}`}
                          >
                            <X size={12} />
                          </button>
                        </div>
                        {linkingTrial === name && (
                          <div className='ml-2 flex items-center gap-2'>
                            <select
                              value=''
                              onChange={async e => {
                                const memberId = e.target.value;
                                if (!memberId) return;
                                await bookingManagement.handleLinkTrialToMember(name, memberId);
                                setLinkingTrial(null);
                              }}
                              className='text-xs border border-gray-300 rounded px-2 py-1 flex-1 max-w-xs'
                            >
                              <option value=''>Select member to link…</option>
                              {/* S441: under-16s only in kids classes — a 4-year-old once got linked to an adult trial */}
                              {sessionDetails.availableMembers
                                .filter(m => /kids|turnen/i.test(sessionDetails.session?.workout_type || '') || !isKidAge(m.date_of_birth))
                                .map(m => (
                                  <option key={m.id} value={m.id}>{m.name}</option>
                                ))}
                            </select>
                            <button
                              type='button'
                              onClick={() => setLinkingTrial(null)}
                              className='text-xs text-gray-500 hover:text-gray-700'
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Drop-ins (one-time visitors, no login — counted for yearly stats) */}
              {(sessionDetails.session.drop_in_names || []).length > 0 && (
                <div>
                  <h3 className='text-base font-semibold text-gray-800 mb-2'>
                    Drop-ins ({sessionDetails.session.drop_in_names.length})
                  </h3>
                  <div className='flex flex-wrap gap-2'>
                    {sessionDetails.session.drop_in_names.map(name => (
                      <div
                        key={name}
                        className='inline-flex items-center gap-1.5 bg-purple-100 text-purple-800 text-sm font-medium px-2.5 py-1 rounded-full border border-purple-200'
                      >
                        {name}
                        <button
                          type='button'
                          onClick={() => bookingManagement.handleRemoveDropIn(name)}
                          className='hover:bg-purple-200 rounded-full w-4 h-4 flex items-center justify-center'
                          title={`Remove ${name}`}
                          aria-label={`Remove ${name}`}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Confirmed Bookings */}
              <div>
                <h3 className='text-base font-semibold text-gray-800 mb-2'>
                  Confirmed Bookings ({nonOgConfirmedCount + (sessionDetails.session.trial_names || []).length + (sessionDetails.session.drop_in_names || []).length}/{sessionDetails.session.capacity === 0 ? '∞' : sessionDetails.session.capacity})
                  {ogCount > 0 && <span className='ml-2 text-sm font-normal text-blue-700'>· {ogCount} OG</span>}
                </h3>
                {confirmedBookings.length === 0 ? (
                  <p className='text-gray-500 text-xs'>No confirmed bookings yet</p>
                ) : (
                  <div className='space-y-1'>
                    {confirmedBookings.map(booking => (
                      <BookingListItem
                        key={booking.id}
                        booking={booking}
                        status='confirmed'
                        onMarkNoShow={bookingManagement.handleMarkNoShow}
                        onLateCancel={bookingManagement.handleLateCancel}
                        onCancelBooking={bookingManagement.handleCancelBooking}
                        onToggleOg={bookingManagement.handleToggleOg}
                        showNoShowBtn={true}
                        showLateCancelBtn={true}
                        showCancelBtn={true}
                        showOgBtn={true}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* No-Shows */}
              {noShowBookings.length > 0 && (
                <div>
                  <h3 className='text-base font-semibold text-gray-800 mb-2'>
                    No-Shows ({noShowBookings.length})
                  </h3>
                  <div className='space-y-1'>
                    {noShowBookings.map(booking => (
                      <BookingListItem
                        key={booking.id}
                        booking={booking}
                        status='no_show'
                        onUndoNoShow={bookingManagement.handleUndoNoShow}
                        showUndoBtn={true}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Late Cancellations */}
              {lateCancelBookings.length > 0 && (
                <div>
                  <h3 className='text-base font-semibold text-gray-800 mb-2'>
                    Late Cancellations ({lateCancelBookings.length})
                  </h3>
                  <div className='space-y-1'>
                    {lateCancelBookings.map(booking => (
                      <BookingListItem
                        key={booking.id}
                        booking={booking}
                        status='late_cancel'
                        onUndoLateCancel={bookingManagement.handleUndoLateCancel}
                        showUndoBtn={true}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Athlete-cancelled bookings */}
              {cancelledBookings.length > 0 && (
                <div>
                  <h3 className='text-sm font-semibold text-gray-600 mb-2'>
                    Cancelled by Athlete ({cancelledBookings.length})
                  </h3>
                  <div className='space-y-1'>
                    {cancelledBookings.map(booking => (
                      <BookingListItem
                        key={booking.id}
                        booking={booking}
                        status='cancelled'
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Waitlist */}
              {waitlistBookings.length > 0 && sessionDetails.session && (() => {
                const cap = sessionDetails.session.capacity;
                const hasCapacity =
                  cap === 0 ||
                  nonOgConfirmedCount + (sessionDetails.session.trial_names || []).length + (sessionDetails.session.drop_in_names || []).length < cap;
                return (
                  <div>
                    <h3 className='text-base font-semibold text-gray-800 mb-2'>
                      Waitlist ({waitlistBookings.length})
                    </h3>
                    <div className='space-y-1'>
                      {waitlistBookings.map(booking => (
                        <BookingListItem
                          key={booking.id}
                          booking={booking}
                          status='waitlist'
                          onPromote={bookingManagement.handlePromoteWaitlist}
                          showPromoteBtn={hasCapacity}
                          onToggleOg={bookingManagement.handleToggleOg}
                          showOgBtn={true}
                          onCancelBooking={bookingManagement.handleCancelBooking}
                          showCancelBtn={true}
                        />
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        {sessionDetails.session && (
          <div className={`border-t p-3 bg-gray-50 flex justify-between items-center ${
            isMobile ? '' : 'rounded-b-lg'
          }`}>
            {sessionDetails.session.status !== 'cancelled' && (
              <div className='flex items-center gap-2'>
                <button
                  onClick={sessionEditing.handleToggleLock}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg transition text-sm ${
                    sessionEditing.isEffectivelyLocked
                      ? 'bg-amber-500 hover:bg-amber-600 text-white'
                      : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                  }`}
                  title={sessionEditing.isEffectivelyLocked ? 'Unlock session for bookings' : 'Lock session to prevent bookings'}
                >
                  {sessionEditing.isEffectivelyLocked ? <Unlock size={16} /> : <Lock size={16} />}
                  {sessionEditing.isEffectivelyLocked ? 'Unlock' : 'Lock'}
                </button>
                <button
                  onClick={sessionEditing.handleToggleAthleteVisibility}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg transition text-sm ${
                    sessionEditing.isHiddenFromAthletes
                      ? 'bg-purple-600 hover:bg-purple-700 text-white'
                      : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                  }`}
                  title={sessionEditing.isHiddenFromAthletes ? 'Make this session visible/bookable to athletes' : 'Hide this session from the athlete app (not bookable)'}
                >
                  {sessionEditing.isHiddenFromAthletes ? <EyeOff size={16} /> : <Eye size={16} />}
                  {sessionEditing.isHiddenFromAthletes ? 'Hidden' : 'Hide'}
                </button>
                <button
                  onClick={sessionEditing.handleTogglePrivate}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg transition text-sm ${
                    sessionEditing.isPrivate
                      ? 'bg-indigo-700 hover:bg-indigo-800 text-white'
                      : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                  }`}
                  title={sessionEditing.isPrivate ? 'Make this a normal session (visible + exercises tracked)' : 'Private event: hide from athletes AND exclude its exercises from search, Planner & analytics (for special events / non-WOD sessions)'}
                >
                  {sessionEditing.isPrivate ? <Shield size={16} /> : <ShieldOff size={16} />}
                  {sessionEditing.isPrivate ? 'Private' : 'Private'}
                </button>
                <button
                  onClick={sessionEditing.handleCancelSession}
                  className='flex items-center gap-2 px-4 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-lg transition text-sm'
                >
                  <Trash2 size={16} />
                  Cancel Session
                </button>
              </div>
            )}
            {sessionDetails.session.status === 'cancelled' && (
              <button
                onClick={sessionEditing.handleRestoreSession}
                className='flex items-center gap-2 px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg transition text-sm'
                title='Reopen this session and restore its bookings (undo an accidental cancel)'
              >
                <RotateCcw size={16} />
                Restore Session
              </button>
            )}
            <button
              onClick={onClose}
              className='px-5 py-2.5 bg-gray-300 hover:bg-gray-400 text-gray-800 rounded-lg transition text-sm ml-auto'
            >
              Close
            </button>
          </div>
        )}
      </div>
    </>
    </FocusTrap>
  );
}
