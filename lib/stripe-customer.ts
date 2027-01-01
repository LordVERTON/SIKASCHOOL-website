/**
 * Helpers pour associer un user SikaSchool à un Stripe Customer.
 * Cette association métier est stockée dans profiles.stripe_customer_id.
 */

import { stripe, stripeMode, assertStripeConfigured } from './stripe';
import { supabaseAdmin } from './supabase';

interface UserRow {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  stripe_customer_id: string | null;
}

/**
 * Retourne l'ID Stripe Customer du user ; le crée si nécessaire.
 */
export async function getOrCreateStripeCustomer(
  userId: string
): Promise<string> {
  assertStripeConfigured();

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id, email, first_name, last_name, stripe_customer_id')
    .eq('id', userId)
    .single();

  if (error || !data) {
    throw new Error(`[stripe-customer] User introuvable: ${userId}`);
  }

  const user = data as UserRow;

  const demoCustomer = user.stripe_customer_id?.startsWith('cus_demo_');
  if (demoCustomer && stripeMode !== 'test')
    throw new Error('Demo billing identity refused in live mode');
  if (user.stripe_customer_id && !demoCustomer) {
    return user.stripe_customer_id;
  }

  const fullName = [user.first_name, user.last_name]
    .filter(Boolean)
    .join(' ')
    .trim();

  const customer = await stripe.customers.create(
    {
      email: user.email,
      name: fullName || undefined,
      metadata: {
        sikaschool_user_id: user.id,
      },
    },
    { idempotencyKey: `sikaschool-customer-${stripeMode}-${userId}` }
  );

  const { error: updateError } = await supabaseAdmin
    .from('profiles')
    .update({ stripe_customer_id: customer.id })
    .eq('id', userId);

  if (updateError) {
    throw new Error('Stripe customer association could not be saved');
  }

  return customer.id;
}
