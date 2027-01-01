import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { CREDENTIAL_TYPES } from '@/lib/constants';
import { supabaseAdmin } from '@/lib/supabase';

const OTP_TTL_MS = 10 * 60 * 1000;
const LOGIN_PROOF_TTL_MS = 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;
const MAX_SENDS_PER_WINDOW = 5;
const SEND_WINDOW_MS = 60 * 60 * 1000;

export const MFA_REAUTH_MAX_AGE_MS = 10 * 60 * 1000;

function getOtpSecret(): string {
  const secret =
    process.env.TWO_FA_OTP_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error('Secret de double authentification non configuré');
  }
  return secret;
}

function hashValue(scope: string, value: string): string {
  return createHmac('sha256', getOtpSecret())
    .update(`${scope}:${value}`)
    .digest('hex');
}

function hashOtp(code: string): string {
  return hashValue('otp', code);
}

function hashProof(proof: string): string {
  return hashValue('proof', proof);
}

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

function generateTicket(): string {
  return randomBytes(32).toString('hex');
}

function generateProofToken(): string {
  return randomBytes(32).toString('base64url');
}

export function normalizePhone(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed.startsWith('+')) {
    return `+${trimmed.replace(/\D+/g, '')}`;
  }
  return `+${trimmed.slice(1).replace(/\D+/g, '')}`;
}

export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const clean = phone.trim();
  if (clean.length <= 4) return clean;
  return `${clean.slice(0, 4)}******${clean.slice(-2)}`;
}

export function isTwilioConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_FROM_PHONE
  );
}

export async function sendTwilioSms(
  to: string,
  body: string
): Promise<{ ok: boolean; error?: string }> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_PHONE;

  if (!sid || !token || !from) {
    return {
      ok: false,
      error:
        'Twilio non configuré (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_PHONE)',
    };
  }

  const form = new URLSearchParams();
  form.set('To', to);
  form.set('From', from);
  form.set('Body', body);

  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    }
  );

  if (!response.ok) {
    const details = await response.text();
    return { ok: false, error: `Twilio ${response.status}: ${details}` };
  }

  return { ok: true };
}

export async function isSms2faEnabled(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('user_security_challenges')
    .select('credential_value, is_active')
    .eq('user_id', userId)
    .eq('credential_type', CREDENTIAL_TYPES.SMS_2FA_ENABLED)
    .maybeSingle();
  if (error) throw error;

  return Boolean(data?.is_active && data?.credential_value === 'true');
}

export async function getSms2faPhone(userId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from('user_security_challenges')
    .select('credential_value, is_active')
    .eq('user_id', userId)
    .eq('credential_type', CREDENTIAL_TYPES.SMS_2FA_PHONE)
    .maybeSingle();
  if (error) throw error;

  if (!data?.is_active) return null;
  return typeof data.credential_value === 'string'
    ? data.credential_value
    : null;
}

export async function saveSms2faPhone(
  userId: string,
  phone: string
): Promise<void> {
  const { error } = await supabaseAdmin.from('user_security_challenges').upsert(
    {
      user_id: userId,
      credential_type: CREDENTIAL_TYPES.SMS_2FA_PHONE,
      credential_value: phone,
      is_active: true,
      expires_at: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,credential_type' }
  );
  if (error) throw error;
}

async function deactivateChallenge(
  userId: string,
  credentialType: string
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('user_security_challenges')
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('credential_type', credentialType);
  if (error) throw error;
}

export async function setSms2faEnabled(
  userId: string,
  enabled: boolean
): Promise<void> {
  // A factor change must not leave an old login code or proof usable.
  await deactivateChallenge(userId, CREDENTIAL_TYPES.SMS_2FA_LOGIN);
  await deactivateChallenge(userId, CREDENTIAL_TYPES.SMS_2FA_PROOF);
  await deactivateChallenge(userId, CREDENTIAL_TYPES.SMS_2FA_SETUP);

  const { error } = await supabaseAdmin.from('user_security_challenges').upsert(
    {
      user_id: userId,
      credential_type: CREDENTIAL_TYPES.SMS_2FA_ENABLED,
      credential_value: enabled ? 'true' : 'false',
      is_active: enabled,
      expires_at: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,credential_type' }
  );
  if (error) throw error;
}

async function issueChallenge(
  userId: string,
  credentialType: string,
  payload: Record<string, unknown>,
  ttlMs: number
): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc('issue_sms_mfa_challenge', {
    p_user_id: userId,
    p_credential_type: credentialType,
    p_payload: payload,
    p_expires_at: new Date(Date.now() + ttlMs).toISOString(),
    p_window_ms: SEND_WINDOW_MS,
    p_max_sends: MAX_SENDS_PER_WINDOW,
  });
  if (error) throw error;
  return data === true;
}

type IssueResult =
  | { ok: true; code: string; ticket: string }
  | { ok: false; reason: 'too_many_requests' };

export async function createSetupCode(
  userId: string,
  phone: string
): Promise<{ ok: true; code: string } | { ok: false }> {
  const code = generateOtpCode();
  const issued = await issueChallenge(
    userId,
    CREDENTIAL_TYPES.SMS_2FA_SETUP,
    { codeHash: hashOtp(code), phone: normalizePhone(phone) },
    OTP_TTL_MS
  );
  return issued ? { ok: true, code } : { ok: false };
}

async function verifyAndConsumeChallenge(
  userId: string,
  credentialType: string,
  codeHash: string,
  ticket: string | null,
  phone: string | null
): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc(
    'verify_and_consume_sms_mfa',
    {
      p_user_id: userId,
      p_credential_type: credentialType,
      p_ticket: ticket,
      p_phone: phone,
      p_code_hash: codeHash,
      p_max_attempts: MAX_VERIFY_ATTEMPTS,
    }
  );
  if (error) throw error;
  return data === 'ok';
}

export async function verifySetupCode(
  userId: string,
  phone: string,
  code: string
): Promise<boolean> {
  if (!code || !/^\d{6}$/.test(code)) return false;
  return verifyAndConsumeChallenge(
    userId,
    CREDENTIAL_TYPES.SMS_2FA_SETUP,
    hashOtp(code),
    null,
    normalizePhone(phone)
  );
}

export async function clearSetupCode(userId: string): Promise<void> {
  await deactivateChallenge(userId, CREDENTIAL_TYPES.SMS_2FA_SETUP);
}

export async function createLoginChallenge(
  userId: string,
  _phone: string
): Promise<IssueResult> {
  const code = generateOtpCode();
  const ticket = generateTicket();
  const issued = await issueChallenge(
    userId,
    CREDENTIAL_TYPES.SMS_2FA_LOGIN,
    { ticket, codeHash: hashOtp(code) },
    OTP_TTL_MS
  );
  return issued
    ? { ok: true, code, ticket }
    : { ok: false, reason: 'too_many_requests' };
}

export async function verifyLoginChallenge(
  userId: string,
  ticket: string,
  code: string
): Promise<boolean> {
  if (!ticket || !code || !/^\d{6}$/.test(code)) return false;
  return verifyAndConsumeChallenge(
    userId,
    CREDENTIAL_TYPES.SMS_2FA_LOGIN,
    hashOtp(code),
    ticket,
    null
  );
}

/** Short-lived, single-use proof that the SMS challenge was completed. */
export async function createLoginProof(userId: string): Promise<string> {
  const proof = generateProofToken();
  const now = Date.now();
  const { error } = await supabaseAdmin.from('user_security_challenges').upsert(
    {
      user_id: userId,
      credential_type: CREDENTIAL_TYPES.SMS_2FA_PROOF,
      credential_value: JSON.stringify({
        codeHash: hashProof(proof),
        attempts: 0,
      }),
      is_active: true,
      last_used_at: null,
      expires_at: new Date(now + LOGIN_PROOF_TTL_MS).toISOString(),
      updated_at: new Date(now).toISOString(),
    },
    { onConflict: 'user_id,credential_type' }
  );
  if (error) throw error;
  return proof;
}

export async function consumeLoginProof(
  userId: string,
  proof: string
): Promise<boolean> {
  if (!proof || proof.length < 32) return false;
  return verifyAndConsumeChallenge(
    userId,
    CREDENTIAL_TYPES.SMS_2FA_PROOF,
    hashProof(proof),
    null,
    null
  );
}

export function hasRecentMfa(
  user: { mfaAt?: number },
  now = Date.now()
): boolean {
  if (typeof user.mfaAt !== 'number' || !Number.isFinite(user.mfaAt)) {
    return false;
  }
  const age = now - user.mfaAt;
  return age >= 0 && age <= MFA_REAUTH_MAX_AGE_MS;
}
