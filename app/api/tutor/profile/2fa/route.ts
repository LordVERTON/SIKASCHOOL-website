import { NextResponse } from 'next/server';
import { getUserSession } from '@/lib/auth';
import { originGuard } from '@/lib/api-access';
import { canAccessTutorFeatures } from '@/lib/admin-permissions';
import { revokeUserSessions } from '@/lib/user-management';
import {
  clearSetupCode,
  createSetupCode,
  getSms2faPhone,
  hasRecentMfa,
  isSms2faEnabled,
  isTwilioConfigured,
  maskPhone,
  normalizePhone,
  saveSms2faPhone,
  sendTwilioSms,
  setSms2faEnabled,
  verifySetupCode,
} from '@/lib/sms-2fa';

export async function GET() {
  const user = await getUserSession();
  if (!user || !canAccessTutorFeatures(user)) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }

  const enabled = await isSms2faEnabled(user.id);
  const phone = await getSms2faPhone(user.id);
  return NextResponse.json({
    enabled,
    phoneMasked: maskPhone(phone),
    twilioConfigured: isTwilioConfigured(),
  });
}

export async function POST(request: Request) {
  const originError = originGuard(request);
  if (originError) return originError;
  try {
    const user = await getUserSession();
    if (!user || !canAccessTutorFeatures(user)) {
      return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const action = String(body.action || '');
    const enabled = await isSms2faEnabled(user.id);
    const reauthRequired = () =>
      NextResponse.json(
        {
          error:
            'Reconnectez-vous avec votre code SMS pour confirmer cette action.',
        },
        { status: 403 }
      );

    if (action === 'disable') {
      if (!enabled) return NextResponse.json({ success: true });
      if (!hasRecentMfa(user)) return reauthRequired();
      await setSms2faEnabled(user.id, false);
      return NextResponse.json({ success: true });
    }

    if (action === 'send_setup_code') {
      if (enabled && !hasRecentMfa(user)) return reauthRequired();
      const rawPhone = String(body.phone || '');
      const phone = normalizePhone(rawPhone);
      if (!phone || phone.length < 8) {
        return NextResponse.json(
          {
            error: 'Numéro invalide. Utilisez un format international (+33...)',
          },
          { status: 400 }
        );
      }

      const challenge = await createSetupCode(user.id, phone);
      if (!challenge.ok) {
        return NextResponse.json(
          { error: 'Trop de codes envoyés. Réessayez plus tard.' },
          { status: 429 }
        );
      }
      const sms = await sendTwilioSms(
        phone,
        `SikaSchool: votre code de vérification pour la double authentification est ${challenge.code}. Il expire dans 10 minutes.`
      );
      if (!sms.ok) {
        return NextResponse.json(
          { error: sms.error || 'Erreur envoi SMS' },
          { status: 502 }
        );
      }
      return NextResponse.json({ success: true, message: 'Code SMS envoyé' });
    }

    if (action === 'verify_setup_code') {
      if (enabled && !hasRecentMfa(user)) return reauthRequired();
      const rawPhone = String(body.phone || '');
      const code = String(body.code || '').trim();
      const phone = normalizePhone(rawPhone);
      if (!code) {
        return NextResponse.json({ error: 'Code requis' }, { status: 400 });
      }

      const valid = await verifySetupCode(user.id, phone, code);
      if (!valid) {
        return NextResponse.json(
          { error: 'Code invalide ou expiré' },
          { status: 400 }
        );
      }

      // End password-only sessions before the factor becomes mandatory.
      await revokeUserSessions(user.id);
      await saveSms2faPhone(user.id, phone);
      await setSms2faEnabled(user.id, true);
      await clearSetupCode(user.id);
      return NextResponse.json({
        success: true,
        reloginRequired: true,
        message: 'Double authentification SMS activée',
      });
    }

    return NextResponse.json({ error: 'Action invalide' }, { status: 400 });
  } catch (error) {
    console.error('Erreur API 2FA tutor:', error);
    return NextResponse.json(
      { error: 'Erreur interne du serveur' },
      { status: 500 }
    );
  }
}
