'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import Image from 'next/image';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';

// Landing page for the password-reset email (Supabase template "Reset password"):
//   /auth/reset?token_hash={{ .TokenHash }}
// The one-time token is only redeemed on click, so mail scanners that open the
// link can't use it up. It needs no PKCE cookie, so any browser/device works.
export default function ResetLinkPage() {
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleContinue = async () => {
    setLoading(true);

    const tokenHash = new URLSearchParams(window.location.search).get('token_hash');
    if (!tokenHash) {
      setFailed(true);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: 'recovery',
      });
      if (error) throw error;
      if (!data.session) throw new Error('No session returned');

      // Success replaces any session already open in this browser. On failure we
      // must NOT continue: /reset-password would act on that other account (S297).
      window.location.replace('/reset-password');
    } catch (err) {
      console.error('Reset link verification failed:', err);
      setFailed(true);
      setLoading(false);
    }
  };

  return (
    <div className='min-h-screen bg-gradient-to-br from-teal-700 to-teal-900 flex items-center justify-center p-4'>
      <div className='bg-white rounded-lg shadow-2xl p-8 max-w-md w-full'>
        <div className='flex justify-center mb-8'>
          <Image src='/logo.png' alt='The Forge Functional Fitness' width={220} height={220} priority />
        </div>

        <h2 className='text-xl font-semibold text-gray-900 text-center mb-2'>Passwort zurücksetzen</h2>

        {failed ? (
          <>
            <div className='bg-red-50 border border-red-200 rounded-lg p-4 mb-6'>
              <p className='text-sm text-red-800'>
                Der Link ist ungültig, abgelaufen oder wurde schon verwendet. Bitte fordere einen neuen an.
              </p>
            </div>
            <Link
              href='/forgot-password'
              className='w-full bg-[#178da6] hover:bg-[#14758c] text-white font-semibold py-3 rounded-lg transition flex items-center justify-center'
            >
              Neuen Link anfordern
            </Link>
          </>
        ) : (
          <>
            <p className='text-sm text-gray-600 text-center mb-6'>
              Klicke auf den Button, um ein neues Passwort festzulegen.
            </p>
            <button
              type='button'
              onClick={handleContinue}
              disabled={loading}
              className='w-full bg-[#178da6] hover:bg-[#14758c] text-white font-semibold py-3 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2'
            >
              {loading ? (
                <>
                  <Loader2 size={20} className='animate-spin' />
                  Einen Moment…
                </>
              ) : (
                'Neues Passwort festlegen'
              )}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
