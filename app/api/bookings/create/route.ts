import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { notifyBookingConfirmed, notifyBookingWaitlisted, notifyParkedMemberBooked } from '@/lib/notifications';
import { getBookingRules, getLockLeadMinutesForSessionType, getMaxVisibleSessionDate, sessionAutoLockInstant, berlinWallClock, berlinWallTimeToUTC, isMinor, isKidAge, berlinToday, getClearedMemberIds, getFoundationsOpenTypes, isTypeOpenToFoundations, isOpenGymType, meetsOpenGymCriteria, getOpenGymAllowedIds } from '@/lib/bookingRules';

export async function POST(request: NextRequest) {
  try {
    // Get auth token from Authorization header
    const authHeader = request.headers.get('Authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const accessToken = authHeader.replace('Bearer ', '');

    // Create Supabase client with auth token
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: {
            Authorization: `Bearer ${accessToken}`
          }
        }
      }
    );

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { sessionId, memberId } = body;

    if (!sessionId) {
      return NextResponse.json(
        { error: 'Session ID is required' },
        { status: 400 }
      );
    }

    // Determine which member to book for (default to authenticated user)
    const bookingMemberId = memberId || user.id;

    // If booking for someone else, verify they're a family member
    if (bookingMemberId !== user.id) {
      const { data: familyMember, error: familyError } = await supabase
        .from('members')
        .select('id, primary_member_id, account_type')
        .eq('id', bookingMemberId)
        .single();

      if (familyError || !familyMember) {
        return NextResponse.json(
          { error: 'Family member not found' },
          { status: 404 }
        );
      }

      // Verify the authenticated user is the primary member
      if (familyMember.account_type !== 'family_member' || familyMember.primary_member_id !== user.id) {
        return NextResponse.json(
          { error: 'You can only book for your own family members' },
          { status: 403 }
        );
      }
    }

    // Check if member is active and get payment/subscription info
    const { data: member } = await supabase
      .from('members')
      .select(`
        id, status, membership_types, primary_payment_method, ten_card_holder_id,
        guardian_only, wellpass_booking_restricted, date_of_birth, parked, name, display_name,
        ten_card_sessions_used, ten_card_total, ten_card_expiry_date,
        athlete_subscription_status, athlete_subscription_end
      `)
      .eq('id', bookingMemberId)
      .single();

    if (!member || member.status !== 'active') {
      return NextResponse.json(
        { error: 'Only active members can book sessions' },
        { status: 403 }
      );
    }

    // Guardian-only accounts (parents who don't train, only manage kids) cannot book sessions
    // for themselves. Their family-member kids can still book via the primary→family path.
    if (member.guardian_only) {
      return NextResponse.json(
        { error: 'Dein Konto ist nur für Erziehungsberechtigte eingerichtet — du trainierst nicht selbst. Füge zuerst ein Familienmitglied (z.B. dein Kind) hinzu, um einen Kurs zu buchen.' },
        { status: 403 }
      );
    }

    // Resolve effective payment method: explicit primary_payment_method wins, else first
    // membership type. This disambiguates multi-membership members (e.g. Miriam =
    // wellpass + ten_card; her self-bookings should not burn her kids' card).
    const effectiveMethod = member.primary_payment_method || member.membership_types?.[0] || null;
    const usesTenCard = effectiveMethod === 'ten_card';

    // Resolve 10-card holder. NULL = debit own card; otherwise debit a different member's
    // card (kid sharing parent's card, e.g. Miriam's three kids).
    const holderId = usesTenCard ? (member.ten_card_holder_id || member.id) : null;

    let holderCard: { id: string; ten_card_sessions_used: number; ten_card_total: number | null; ten_card_expiry_date: string | null } | null = null;
    if (usesTenCard) {
      if (holderId === member.id) {
        holderCard = {
          id: member.id,
          ten_card_sessions_used: member.ten_card_sessions_used || 0,
          ten_card_total: member.ten_card_total,
          ten_card_expiry_date: member.ten_card_expiry_date,
        };
      } else {
        // Service role: the holder can be a separate adult login ("Share a card…",
        // e.g. Torben → Gloria), whose row the booker's RLS can't read. holderId
        // comes from the booker's own row, never from the request.
        const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
        const { data: holder } = await admin
          .from('members')
          .select('id, ten_card_sessions_used, ten_card_total, ten_card_expiry_date')
          .eq('id', holderId)
          .single();
        holderCard = holder;
      }
    }

    // Validate 10-card balance and expiry on the holder's card.
    let tenCardRemaining = 0;
    let tenCardExpiredOn: string | null = null; // set while booking inside the 1-month grace
    let openWaitlist = 0; // open waitlist spots on the card — hoisted for the S431 release-window check
    if (usesTenCard) {
      if (!holderCard) {
        return NextResponse.json(
          { error: '10-card holder not found' },
          { status: 400 }
        );
      }
      const total = holderCard.ten_card_total || 10;
      const used = holderCard.ten_card_sessions_used || 0;
      tenCardRemaining = total - used;

      // Expired: still bookable for 1 month after the expiry date, then blocked
      // (Chris, S416 — expiry is flexible for regulars; long-expired is case by case).
      const expiry = holderCard.ten_card_expiry_date ? holderCard.ten_card_expiry_date.split('T')[0] : null;
      const today = berlinToday();
      if (expiry && expiry < today) {
        const [ey, em, ed] = expiry.split('-').map(Number);
        const g = new Date(Date.UTC(ey, em, ed)); // expiry + 1 month (JS rolls the month)
        const graceEnd = g.toISOString().slice(0, 10);
        if (today > graceEnd) {
          return NextResponse.json(
            { error: 'Deine 10er-Karte ist seit über einem Monat abgelaufen. Bitte kaufe eine neue 10er-Karte in der App oder melde dich bei uns.' },
            { status: 402 } // Payment Required
          );
        }
        tenCardExpiredOn = expiry;
      }

      // Full card: one session over is allowed, then blocked until a new card is
      // bought in the app or the coach renews it after cash payment (Chris, S416).
      // Coach-added bookings don't go through this route, so the coach can still add.
      // Open waitlist spots count as booked: a later promotion debits the card, so
      // without this a full card could reach 2 over via the waitlist. Service role —
      // a shared card's other bookers are hidden from this athlete by RLS.
      if (holderId) {
        const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
        const { data: cardUsers, error: cuErr } = await admin
          .from('members')
          .select('id, primary_payment_method, membership_types')
          .or(`id.eq.${holderId},ten_card_holder_id.eq.${holderId}`);
        const ids = (cardUsers || [])
          .filter(u => (u.primary_payment_method || u.membership_types?.[0] || null) === 'ten_card')
          .map(u => u.id as string);
        if (!cuErr && ids.length > 0) {
          const { count, error: wlErr } = await admin
            .from('bookings')
            .select('id, weekly_sessions!inner(date)', { count: 'exact', head: true })
            .in('member_id', ids)
            .eq('status', 'waitlist')
            .gte('weekly_sessions.date', today);
          if (wlErr) console.error('10-card waitlist count failed:', wlErr); // fail open
          else openWaitlist = count || 0;
        } else if (cuErr) {
          console.error('10-card users lookup failed:', cuErr); // fail open
        }
      }
      if (tenCardRemaining - openWaitlist < 0) {
        return NextResponse.json(
          { error: tenCardRemaining < 0
            ? 'Deine 10er-Karte ist bereits um 1 Session überzogen. Bitte kaufe eine neue 10er-Karte in der App – oder sprich mit Chris oder Mimi.'
            : 'Deine 10er-Karte ist voll und dein Wartelistenplatz zählt schon als Session über dem Limit. Bitte kaufe eine neue 10er-Karte in der App – oder sprich mit Chris oder Mimi.' },
          { status: 402 } // Payment Required
        );
      }
    }

    // Check if session exists and is published
    const { data: session, error: sessionError } = await supabase
      .from('weekly_sessions')
      .select('*, bookings(*)')
      .eq('id', sessionId)
      .single();

    if (sessionError || !session) {
      return NextResponse.json(
        { error: 'Session not found' },
        { status: 404 }
      );
    }

    if (session.status !== 'published' || session.is_private) {
      // Private events are never bookable by athletes, whatever their status. (S399)
      return NextResponse.json(
        { error: 'This session is not available for booking' },
        { status: 400 }
      );
    }

    // S443: parked athletes can't book (Chris). The coaches get the existing push so they
    // can Restart them if it's an error. Coach bookings don't use this route.
    if (member.parked) {
      notifyParkedMemberBooked(member.display_name || member.name || 'A parked athlete', session.date, session.time);
      return NextResponse.json(
        { error: 'Buchungen sind für dich gerade nicht möglich – bitte melde dich bei Chris oder Mimi.' },
        { status: 403 }
      );
    }

    // Kids / Eltern-Kind-Turnen / Teens classes can only be booked under a CHILD's
    // name (a registered family_member, via the primary→family path), never under the
    // adult's own name — regardless of whether they've registered a child yet. To book
    // one, a parent must first register their child as a family member. Non-kids classes
    // (WOD, Foundations, Diapers & Dumbbells, etc.) are unaffected and bookable for self.
    // Mirrors the inline UI guard in app/member/book/page.tsx. Normalize (strip
    // spaces/hyphens/punctuation) so every spelling matches — e.g.
    // "Eltern-Kind-Turnen (2-6J)" and "ElternKind Turnen" both → "elternkindturnen"
    // (hyphenated variants previously slipped past the startsWith match).
    // S414: a minor with their own login (by date_of_birth) may book for themselves.
    if (bookingMemberId === user.id && !isMinor(member.date_of_birth)) {
      const kidsKeywords = ['kids', 'kidsteens', 'kidsandteens', 'fitkidsturnen', 'elternkindturnen'];
      const sessionTypeNorm = (session.workout_type || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const isKidsClass = sessionTypeNorm !== '' && kidsKeywords.some(k => sessionTypeNorm.startsWith(k));
      if (isKidsClass) {
        return NextResponse.json(
          { error: 'Diese Klasse ist für Kinder/Jugendliche — bitte registriere dein Kind als Familienmitglied und buche unter seinem Namen, nicht unter deinem eigenen.' },
          { status: 403 }
        );
      }
    }

    // S430: Foundations athletes (no foundations_clearances row) may only book session
    // types open to Foundations. Kids classes follow the kids rule above instead.
    // Coaches book them into other classes by hand — coach bookings don't use this route.
    {
      const typeNorm = (session.workout_type || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const kidsKeywords = ['kids', 'kidsteens', 'kidsandteens', 'fitkidsturnen', 'elternkindturnen'];
      const isKidsClass = typeNorm !== '' && kidsKeywords.some(k => typeNorm.startsWith(k));
      // S431: kids (under 16 by DOB) may only book kids classes themselves. A coach books
      // them into anything else by hand (e.g. Neo into a WOD). Kids never need Foundations
      // clearance — getClearedMemberIds counts them as cleared. 16–17 = adult rules.
      if (!isKidsClass && isKidAge(member.date_of_birth)) {
        return NextResponse.json(
          { error: 'Kinder/Jugendliche können nur Kinderklassen buchen – für andere Klassen bitte mit Chris oder Mimi sprechen.' },
          { status: 403 }
        );
      }
      if (!isKidsClass && isOpenGymType(session.workout_type)) {
        // S443: Open Gym (no coach present) = Member, active Athlete App, or Wellpass with
        // enough check-ins. Foundations athletes only if a coach allowed them individually
        // (the Booking Rules tick-box doesn't apply to Open Gym). Message never names Wellpass.
        const [cleared, allowed] = await Promise.all([
          getClearedMemberIds([bookingMemberId]),
          getOpenGymAllowedIds([bookingMemberId]),
        ]);
        const foundationsOk = cleared.has(bookingMemberId) || allowed.has(bookingMemberId);
        if (!foundationsOk || !meetsOpenGymCriteria(member)) {
          return NextResponse.json(
            { error: 'Open Gym ist für dich nicht freigegeben – bitte sprich mit Chris oder Mimi.' },
            { status: 403 }
          );
        }
      } else if (!isKidsClass) {
        const [cleared, openTypes] = await Promise.all([
          getClearedMemberIds([bookingMemberId]),
          getFoundationsOpenTypes(),
        ]);
        if (!cleared.has(bookingMemberId) && !isTypeOpenToFoundations(session.workout_type, openTypes)) {
          return NextResponse.json(
            { error: 'Diese Klasse ist noch nicht für dich freigegeben – bitte sprich mit Chris oder Mimi.' },
            { status: 403 }
          );
        }
      }
    }

    // Load coach-configurable booking rules
    const rules = await getBookingRules();

    // S431: a full 10-card (no sessions left, open waitlist spots counted) can't book
    // anything in the release window — release day (Sunday) from the release time to
    // midnight. The usual "one session over" allowance doesn't apply then. Coach-added
    // bookings don't use this route.
    if (usesTenCard && tenCardRemaining - openWaitlist <= 0) {
      const now = berlinWallClock(new Date());
      const [rh, rm] = rules.next_week_release_time.split(':').map(Number);
      const afterRelease = now.hour > rh || (now.hour === rh && now.minute >= rm);
      if (now.dow === rules.next_week_release_day_of_week && afterRelease) {
        return NextResponse.json(
          { error: 'Deine 10er-Karte ist voll. Bitte kaufe eine neue 10er-Karte in der App – oder sprich mit Chris oder Mimi.' },
          { status: 402 } // Payment Required
        );
      }
    }

    // Check if session is locked (manually or auto-locked by lead time before start).
    // Per-session-type override wins over the global booking_rules value.
    // (weekly_sessions.workout_type is legacy-named but holds the session_type value.)
    const leadMinutes = await getLockLeadMinutesForSessionType(session.workout_type);
    const lockThreshold = sessionAutoLockInstant(session.date, session.time, leadMinutes, rules);
    const isEffectivelyLocked =
      session.is_locked === true ||
      (session.is_locked === null && lockThreshold < new Date());

    if (isEffectivelyLocked) {
      return NextResponse.json(
        { error: 'This session is locked and no longer accepting bookings' },
        { status: 403 }
      );
    }

    // Next-week release gate: reject sessions whose date is past the visibility cutoff.
    // Mirrors the athlete-side query filter so determined replays of /api/bookings/create
    // can't bypass the gate (see getMaxVisibleSessionDate for the cutoff logic).
    // Wellpass-restricted members get the release shifted later — matches the page-side
    // gating in /member/book.
    const maxVisibleDate = getMaxVisibleSessionDate(rules, undefined, member.wellpass_booking_restricted === true);
    const sessionDayDate = new Date(`${session.date}T00:00:00`);
    if (sessionDayDate > maxVisibleDate) {
      return NextResponse.json(
        { error: 'This session is not yet open for booking' },
        { status: 403 }
      );
    }

    // Wellpass under-attendance restriction (release-day cap).
    // Blocked members (members.wellpass_booking_restricted=true) get their booking
    // window opened later via the offset above. On top of that, on the RELEASE DAY
    // itself they may make only ONE booking — so when their (later) window opens they
    // grab a single class and leave the rest of that day's release for priority
    // athletes. From the day AFTER release onward there is no special cap; they book
    // the rest of the week freely (subject to the normal everyone-limits below).
    // Per-member (not household). Paused identities are fully exempt.
    // Hoisted so the post-insert reconciliation (after the booking is created) can
    // re-check atomicity: the count check below is check-then-act, so two requests
    // fired in quick succession can both read "0 bookings today" before either inserts.
    let releaseDayCapApplies = false;
    let releaseDayStart: Date | null = null;
    const releaseDayCapMessage =
      // S436 (Chris): athlete-facing text must never name Wellpass or a restriction tier —
      // contractually Wellpass members get the same offer. No reason given on purpose.
      'Heute ist nur eine Buchung möglich. Ab morgen kannst du den Rest der Woche buchen. Sprich mit Chris oder Mimi, wenn du Fragen hast.';
    if (member.wellpass_booking_restricted) {
      const nowBerlin = berlinWallClock(new Date());
      if (nowBerlin.dow === rules.next_week_release_day_of_week) {
        const supabaseAdmin = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        // Pause override: if ANY linked identity is paused (injury/vacation), lift
        // the restriction entirely. Service-role — RLS hides cross-member rows.
        const { data: ownIdentityRows } = await supabaseAdmin
          .from('wellpass_identity_members')
          .select('wellpass_identity_id')
          .eq('member_id', bookingMemberId);
        const identityIds = Array.from(
          new Set((ownIdentityRows ?? []).map((r) => r.wellpass_identity_id))
        );
        let isPaused = false;
        if (identityIds.length > 0) {
          const { data: pausedRows } = await supabaseAdmin
            .from('wellpass_identities')
            .select('id')
            .in('id', identityIds)
            .not('paused_at', 'is', null)
            .limit(1);
          isPaused = !!(pausedRows && pausedRows.length > 0);
        }

        if (!isPaused) {
          // Berlin-day boundaries for "today" → filter bookings.created_at.
          releaseDayStart = berlinWallTimeToUTC(nowBerlin.year, nowBerlin.month, nowBerlin.day, 0, 0, 0);
          releaseDayCapApplies = true;
          const dayEnd = new Date(releaseDayStart.getTime() + 24 * 60 * 60 * 1000);

          const { count: todaysBookings } = await supabaseAdmin
            .from('bookings')
            .select('id', { count: 'exact', head: true })
            .eq('member_id', bookingMemberId)
            .eq('status', 'confirmed')
            .gte('created_at', releaseDayStart.toISOString())
            .lt('created_at', dayEnd.toISOString());

          if ((todaysBookings ?? 0) >= 1) {
            return NextResponse.json({ error: releaseDayCapMessage }, { status: 403 });
          }
        }
      }
    }

    // Advance-booking horizon cap
    if (rules.advance_booking_days !== null) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const maxDate = new Date(today);
      maxDate.setDate(today.getDate() + rules.advance_booking_days);
      const sessionDayOnly = new Date(session.date);
      if (sessionDayOnly > maxDate) {
        return NextResponse.json(
          { error: `You can only book up to ${rules.advance_booking_days} days in advance` },
          { status: 403 }
        );
      }
    }

    // Per-day cap
    if (rules.max_bookings_per_day !== null) {
      const { data: dayBookings } = await supabase
        .from('bookings')
        .select('id, weekly_sessions!inner(date)')
        .eq('member_id', bookingMemberId)
        .in('status', ['confirmed', 'waitlist'])
        .eq('weekly_sessions.date', session.date);

      if ((dayBookings?.length || 0) >= rules.max_bookings_per_day) {
        return NextResponse.json(
          { error: `Daily booking limit reached (${rules.max_bookings_per_day} per day)` },
          { status: 403 }
        );
      }
    }

    // Per-week cap (Monday–Sunday containing session.date)
    if (rules.max_bookings_per_week !== null) {
      const sessionDay = new Date(session.date);
      const dayOfWeek = sessionDay.getDay(); // 0 = Sunday
      const monday = new Date(sessionDay);
      monday.setDate(sessionDay.getDate() - ((dayOfWeek + 6) % 7));
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      const fmt = (d: Date) => d.toISOString().split('T')[0];

      const { data: weekBookings } = await supabase
        .from('bookings')
        .select('id, weekly_sessions!inner(date)')
        .eq('member_id', bookingMemberId)
        .in('status', ['confirmed', 'waitlist'])
        .gte('weekly_sessions.date', fmt(monday))
        .lte('weekly_sessions.date', fmt(sunday));

      if ((weekBookings?.length || 0) >= rules.max_bookings_per_week) {
        return NextResponse.json(
          { error: `Weekly booking limit reached (${rules.max_bookings_per_week} per week)` },
          { status: 403 }
        );
      }
    }

    // Check if member already has a booking for this session
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const existingBooking = session.bookings?.find((b: any) => b.member_id === bookingMemberId && (b.status === 'confirmed' || b.status === 'waitlist'));
    if (existingBooking) {
      return NextResponse.json(
        { error: 'This member has already booked this session' },
        { status: 400 }
      );
    }

    // Count confirmed bookings + trial athletes toward capacity. OG bookings (is_og=true)
    // are off-capacity — OG athletes are admitted alongside the class but don't do the WOD,
    // so they don't consume a slot. Trial names live in weekly_sessions.trial_names (string[])
    // and DO consume capacity (matches the coach-side useBookingManagement check).
    // is_trial bookings are also off-capacity (S351) — they shadow a trial_names entry which
    // already counts; including them would double-book the slot.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const confirmedBookingCount = session.bookings?.filter((b: any) => b.status === 'confirmed' && !b.is_og && !b.is_trial).length || 0;
    const trialCount = (session.trial_names as string[] | null)?.length ?? 0;
    const onCapacityCount = confirmedBookingCount + trialCount;

    // Determine booking status (confirmed or waitlist). capacity === 0 means unlimited.
    const bookingStatus = session.capacity === 0 || onCapacityCount < session.capacity ? 'confirmed' : 'waitlist';

    // Create booking. ten_card_consumed=true if this booking eats a session from the
    // holder's card. The DB trigger (S351 Path B) recomputes members.ten_card_sessions_used
    // from the sum of consumed=true bookings — we no longer manually +1 the counter.
    const consumesCard = bookingStatus === 'confirmed' && usesTenCard;
    const { data: booking, error: bookingError } = await supabase
      .from('bookings')
      .insert({
        session_id: sessionId,
        member_id: bookingMemberId,
        status: bookingStatus,
        booked_at: new Date().toISOString(),
        ten_card_consumed: consumesCard,
      })
      .select()
      .single();

    if (bookingError) {
      console.error('Booking creation error:', bookingError);
      return NextResponse.json(
        { error: 'Failed to create booking' },
        { status: 500 }
      );
    }

    // Release-day cap — concurrency reconciliation. The pre-check above is check-then-act,
    // so two rapid requests can both pass it before either inserts (observed: a restricted
    // member booked 2 sessions ~9s apart on release day). Now that this booking is committed,
    // re-check: if another CONFIRMED release-day booking by this member was created earlier,
    // this request lost the race — roll it back. Earliest created_at wins, deterministically.
    // (Deleting the booking also auto-corrects the ten-card counter via the S351 trigger.)
    if (releaseDayCapApplies && releaseDayStart && bookingStatus === 'confirmed') {
      const supabaseAdmin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      );
      const { count: earlierBookings } = await supabaseAdmin
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('member_id', bookingMemberId)
        .eq('status', 'confirmed')
        .gte('created_at', releaseDayStart.toISOString())
        .lt('created_at', booking.created_at)
        .neq('id', booking.id);
      if ((earlierBookings ?? 0) >= 1) {
        await supabaseAdmin.from('bookings').delete().eq('id', booking.id);
        return NextResponse.json({ error: releaseDayCapMessage }, { status: 403 });
      }
    }

    // For the response, re-read the holder's now-trigger-maintained counter so the UI
    // gets accurate remaining.
    let newTenCardRemaining = tenCardRemaining;
    if (consumesCard && holderCard) {
      // Service role — a shared card's holder may be another adult login (RLS-hidden).
      const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
      const { data: refreshedHolder } = await admin
        .from('members')
        .select('ten_card_total, ten_card_sessions_used')
        .eq('id', holderCard.id)
        .single();
      if (refreshedHolder) {
        newTenCardRemaining = (refreshedHolder.ten_card_total || 10) - (refreshedHolder.ten_card_sessions_used || 0);
      }
    }

    // Fire-and-forget push notification
    if (bookingStatus === 'confirmed') {
      notifyBookingConfirmed(bookingMemberId, session.date, session.time);
    } else {
      notifyBookingWaitlisted(bookingMemberId, session.date, session.time);
    }

    // Build response with payment info for UI warnings
    const response: {
      success: boolean;
      message: string;
      booking: { id: string; status: string };
      paymentInfo?: {
        type: 'subscription' | '10card';
        sessionsRemaining?: number;
        lowSessionsWarning?: boolean;
      };
    } = {
      success: true,
      message: bookingStatus === 'confirmed'
        ? 'Session booked successfully'
        : 'Added to waitlist. Coach will be notified.',
      booking: {
        id: booking.id,
        status: booking.status
      }
    };

    // Add 10-card warning if applicable
    if (usesTenCard && booking.status === 'confirmed') {
      response.paymentInfo = {
        type: '10card',
        sessionsRemaining: newTenCardRemaining,
        lowSessionsWarning: newTenCardRemaining <= 3
      };

      // 10-card bookings get the whole message in German (athlete-facing, S416).
      if (newTenCardRemaining < 0) {
        response.message = '⚠️ Session gebucht – deine 10er-Karte ist jetzt um 1 Session überzogen. Bitte kaufe eine neue 10er-Karte in der App – oder sprich mit Chris oder Mimi.';
      } else if (newTenCardRemaining === 0) {
        // S431 (Chris): the "no more bookings" note belongs here, on the last session.
        response.message = '🎫 Session gebucht – das war die letzte Session auf deiner 10er-Karte! Weitere Buchungen sind erst mit einer neuen 10er-Karte möglich.';
      } else if (newTenCardRemaining === 1) {
        response.message = '⚠️ Session gebucht – nur noch 1 Session auf deiner 10er-Karte!';
      } else if (newTenCardRemaining <= 3) {
        response.message = `Session gebucht. ⚠️ Noch ${newTenCardRemaining} Sessions auf deiner 10er-Karte.`;
      } else {
        response.message = 'Session gebucht.';
      }
      if (tenCardExpiredOn) {
        const [y, m, d] = tenCardExpiredOn.split('-');
        response.message += ` ⚠️ Deine 10er-Karte ist am ${d}.${m}.${y} abgelaufen – bitte kaufe bald eine neue.`;
      }
    }

    return NextResponse.json(response, { status: 201 });

  } catch (error) {
    console.error('Book session error:', error);
    return NextResponse.json(
      { error: 'An unexpected error occurred' },
      { status: 500 }
    );
  }
}
