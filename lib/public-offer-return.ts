export type CheckoutReturnPath =
  '/packs' | '/book-online' | '/student/paiements' | '/family/paiements';

/** Keep payment buttons on their current space; other pages return to the packs page. */
export function getCheckoutReturnPath(
  pathname: string | null | undefined
): CheckoutReturnPath {
  if (pathname === '/student/paiements' || pathname === '/family/paiements')
    return pathname;
  return '/packs';
}

/** Only known offer/payment pages are accepted; other sign-ins keep role routing. */
export function getPublicOfferReturnPath(
  path: string | null | undefined,
  role: string
): CheckoutReturnPath | null {
  if (role !== 'STUDENT' && role !== 'PARENT') return null;
  if (path === '/packs' || path === '/book-online') return path;
  if (path === '/student/paiements' || path === '/family/paiements')
    return role === 'PARENT' ? '/family/paiements' : '/student/paiements';
  return null;
}
