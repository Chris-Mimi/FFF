import { sendToUser, sendToAllMembers, sendToCoaches, type PushPayload } from './web-push';

// Athlete-facing pushes are German (all members are German); coach-facing ones stay
// English. Athlete bodies avoid "du" where they can: a child's push goes to the
// parent with the child's first name in front of the title (sendToUser).

/**
 * Notify all subscribed members that a new workout has been published.
 * Fire-and-forget — errors are logged but never block the caller.
 */
export function notifyWodPublished(workoutName: string, workoutDate: string): void {
  const dateFormatted = new Date(workoutDate + 'T00:00:00').toLocaleDateString('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const payload: PushPayload = {
    title: 'Neues Workout online',
    body: workoutName ? `${workoutName} — ${dateFormatted}` : dateFormatted,
    data: { url: '/member/book', type: 'wod_published' },
  };

  // Fire-and-forget — don't await
  sendToAllMembers(payload, 'wod_published').catch((err) =>
    console.error('notifyWodPublished failed:', err)
  );
}

/**
 * Notify a specific user about a booking confirmation.
 */
export function notifyBookingConfirmed(userId: string, sessionDate: string, sessionTime: string): void {
  const dateFormatted = new Date(sessionDate + 'T00:00:00').toLocaleDateString('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const time = sessionTime.slice(0, 5);

  const payload: PushPayload = {
    title: 'Buchung bestätigt',
    body: `Platz gesichert – ${dateFormatted} um ${time} Uhr`,
    data: { url: '/member/book', type: 'booking_confirmed' },
  };

  sendToUser(userId, payload, 'booking_confirmed').catch((err) =>
    console.error('notifyBookingConfirmed failed:', err)
  );
}

/**
 * Notify a specific user they've been added to the waitlist.
 */
export function notifyBookingWaitlisted(userId: string, sessionDate: string, sessionTime: string): void {
  const dateFormatted = new Date(sessionDate + 'T00:00:00').toLocaleDateString('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const time = sessionTime.slice(0, 5);

  const payload: PushPayload = {
    title: 'Warteliste',
    body: `Session voll – Wartelistenplatz für ${dateFormatted} um ${time} Uhr`,
    data: { url: '/member/book', type: 'booking_waitlisted' },
  };

  sendToUser(userId, payload, 'booking_waitlisted').catch((err) =>
    console.error('notifyBookingWaitlisted failed:', err)
  );
}

/**
 * Notify a user they've been promoted from the waitlist to confirmed.
 */
export function notifyWaitlistPromoted(userId: string, sessionDate: string, sessionTime: string): void {
  const dateFormatted = new Date(sessionDate + 'T00:00:00').toLocaleDateString('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const time = sessionTime.slice(0, 5);

  const payload: PushPayload = {
    title: 'Platz frei geworden!',
    body: `Von der Warteliste nachgerückt – ${dateFormatted} um ${time} Uhr ist jetzt fest gebucht`,
    data: { url: '/member/book', type: 'booking_promoted' },
  };

  sendToUser(userId, payload, 'booking_promoted').catch((err) =>
    console.error('notifyWaitlistPromoted failed:', err)
  );
}

/**
 * Notify a specific user that their session has been cancelled by the coach.
 */
export function notifySessionCancelled(userId: string, sessionDate: string, sessionTime: string): void {
  const dateFormatted = new Date(sessionDate + 'T00:00:00').toLocaleDateString('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const time = sessionTime.slice(0, 5);

  const payload: PushPayload = {
    title: 'Session abgesagt',
    body: `${dateFormatted} um ${time} Uhr wurde vom Coach abgesagt`,
    data: { url: '/member/book', type: 'session_cancelled' },
  };

  sendToUser(userId, payload, 'session_cancelled').catch((err) =>
    console.error('notifySessionCancelled failed:', err)
  );
}

/**
 * Notify an athlete (or, for a child, the parent — sendToUser redirects) that
 * the coach marked them as a no-show (S416). German, athlete-facing.
 */
export function notifyNoShow(
  memberId: string,
  sessionDate: string,
  sessionTime: string,
  opts: { childFirstName?: string | null; tenCard: boolean }
): void {
  const dateFormatted = new Date(sessionDate + 'T00:00:00').toLocaleDateString('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const time = sessionTime.slice(0, 5);
  const who = opts.childFirstName
    ? `${opts.childFirstName} war für ${dateFormatted} um ${time} gebucht, ist aber nicht erschienen.`
    : `Du warst für ${dateFormatted} um ${time} gebucht, bist aber nicht erschienen.`;
  const tail = opts.tenCard
    ? ` Die Session wird von ${opts.childFirstName ? 'der' : 'deiner'} 10er-Karte abgezogen.`
    : ' Bitte storniere rechtzeitig, wenn du nicht kommen kannst.';

  const payload: PushPayload = {
    title: 'Nicht erschienen',
    body: who + tail,
    data: { url: '/member/book', type: 'session_cancelled' },
  };

  sendToUser(memberId, payload, 'session_cancelled').catch((err) =>
    console.error('notifyNoShow failed:', err)
  );
}

/**
 * Notify a user that the coach added them to a session.
 */
export function notifyCoachBooked(userId: string, sessionDate: string, sessionTime: string, status: 'confirmed' | 'waitlist'): void {
  const dateFormatted = new Date(sessionDate + 'T00:00:00').toLocaleDateString('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const time = sessionTime.slice(0, 5);

  const isConfirmed = status === 'confirmed';
  const payload: PushPayload = {
    title: isConfirmed ? 'Vom Coach gebucht' : 'Warteliste',
    body: isConfirmed
      ? `Vom Coach eingebucht für ${dateFormatted} um ${time} Uhr`
      : `Vom Coach auf die Warteliste gesetzt – ${dateFormatted} um ${time} Uhr`,
    data: { url: '/member/book', type: isConfirmed ? 'booking_confirmed' : 'booking_waitlisted' },
  };

  const notificationType = isConfirmed ? 'booking_confirmed' : 'booking_waitlisted';
  sendToUser(userId, payload, notificationType).catch((err) =>
    console.error('notifyCoachBooked failed:', err)
  );
}

/**
 * Notify a user that the coach removed them from a session.
 */
export function notifyCoachRemoved(userId: string, sessionDate: string, sessionTime: string): void {
  const dateFormatted = new Date(sessionDate + 'T00:00:00').toLocaleDateString('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const time = sessionTime.slice(0, 5);

  const payload: PushPayload = {
    title: 'Buchung entfernt',
    body: `Der Coach hat die Buchung für ${dateFormatted} um ${time} Uhr entfernt`,
    data: { url: '/member/book', type: 'session_cancelled' },
  };

  sendToUser(userId, payload, 'session_cancelled').catch((err) =>
    console.error('notifyCoachRemoved failed:', err)
  );
}

/**
 * Notify a user they achieved a new personal record.
 */
export function notifyPrAchieved(userId: string, liftOrBenchmark: string, value: string): void {
  const payload: PushPayload = {
    title: 'Neuer PR!',
    body: `${liftOrBenchmark}: ${value}`,
    data: { url: '/athlete?tab=records', type: 'pr_achieved' },
  };

  sendToUser(userId, payload, 'pr_achieved').catch((err) =>
    console.error('notifyPrAchieved failed:', err)
  );
}

/**
 * Notify a user that a coach awarded them an achievement.
 */
export function notifyAchievementAwarded(userId: string, achievementName: string): void {
  const payload: PushPayload = {
    title: 'Erfolg freigeschaltet!',
    body: `Vom Coach verliehen: ${achievementName}`,
    data: { url: '/athlete?tab=records', type: 'achievement_awarded' },
  };

  sendToUser(userId, payload, 'achievement_awarded').catch((err) =>
    console.error('notifyAchievementAwarded failed:', err)
  );
}

/**
 * Notify athletes that the coach recorded their scores.
 * Called after coach bulk save — one notification per athlete.
 */
export function notifyScoreRecorded(userId: string, workoutName: string): void {
  const payload: PushPayload = {
    title: 'Ergebnis eingetragen',
    body: workoutName
      ? `Der Coach hat das Ergebnis für ${workoutName} eingetragen`
      : 'Der Coach hat das Ergebnis eingetragen',
    data: { url: '/athlete?tab=workouts', type: 'score_recorded' },
  };

  sendToUser(userId, payload, 'score_recorded').catch((err) =>
    console.error('notifyScoreRecorded failed:', err)
  );
}

/**
 * Notify all coaches that an athlete is querying their score.
 * Fire-and-forget — no preference check (coaches always receive these).
 */
export async function notifyScoreQuery(athleteName: string, workoutName: string, message: string) {
  const payload: PushPayload = {
    title: 'Score Query',
    body: `${athleteName} is querying their score${workoutName ? ` for ${workoutName}` : ''}: "${message}"`,
    data: { url: '/coach', type: 'score_query' },
  };

  sendToCoaches(payload, 'score_query').catch((err) =>
    console.error('notifyScoreQuery failed:', err)
  );
}

/**
 * Notify an athlete that their subscription is expiring soon.
 */
export function notifySubscriptionExpiring(userId: string, daysLeft: number): void {
  const payload: PushPayload = {
    title: 'Abo läuft aus',
    body: `Dein Forge Athlete Abo läuft in ${daysLeft} Tagen aus. Sprich deinen Coach an, um zu verlängern.`,
    data: { url: '/athlete', type: 'subscription_expiring' },
  };

  sendToUser(userId, payload).catch((err) =>
    console.error('notifySubscriptionExpiring failed:', err)
  );
}

/**
 * Notify coaches that a member's subscription is expiring soon.
 */
export function notifySubscriptionExpiringCoach(memberName: string, daysLeft: number): void {
  const payload: PushPayload = {
    title: 'Subscription Expiring',
    body: `${memberName}'s subscription expires in ${daysLeft} days.`,
    data: { url: '/coach/members', type: 'subscription_expiring' },
  };

  sendToCoaches(payload, 'subscription_expiring').catch((err) =>
    console.error('notifySubscriptionExpiringCoach failed:', err)
  );
}

/**
 * Notify coaches that a new member has registered and is awaiting approval.
 */
export function notifyNewMemberRegistered(memberName: string, memberEmail: string): void {
  const payload: PushPayload = {
    title: 'New Member Registration',
    body: `${memberName} (${memberEmail}) is awaiting approval`,
    data: { url: '/coach/members', type: 'new_registration' },
  };

  sendToCoaches(payload, 'new_registration').catch((err) =>
    console.error('notifyNewMemberRegistered failed:', err)
  );
}

/**
 * Notify coaches that a PARKED member has booked a session — a sign they're
 * coming back, so the coach can Restart them from the Parked tab.
 */
export function notifyParkedMemberBooked(memberName: string, sessionDate: string, sessionTime: string): void {
  const dateFormatted = new Date(sessionDate + 'T00:00:00').toLocaleDateString('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const payload: PushPayload = {
    title: 'Parked athlete tried to book',
    body: `${memberName} tried to book ${dateFormatted} at ${sessionTime} (refused). Restart them?`,
    data: { url: '/coach/members', type: 'parked_member_booked' },
  };

  sendToCoaches(payload, 'parked_member_booked').catch((err) =>
    console.error('notifyParkedMemberBooked failed:', err)
  );
}

/**
 * Notify coaches that a member's payment has failed.
 */
export function notifyPaymentFailed(memberName: string): void {
  const payload: PushPayload = {
    title: 'Payment Failed',
    body: `${memberName}'s subscription payment failed. Stripe will retry automatically.`,
    data: { url: '/coach/members', type: 'payment_failed' },
  };

  sendToCoaches(payload, 'payment_failed').catch((err) =>
    console.error('notifyPaymentFailed failed:', err)
  );
}
