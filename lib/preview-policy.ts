import { NextResponse, type NextRequest } from 'next/server';

const publicData = new Set([
  '/api/faqs',
  '/api/testimonials',
  '/api/tutor-subjects',
]);
const privatePage = /^\/(?:auth|student|family|tutor|class|live)(?:\/|$)/;

export async function publicPreviewResponse(
  request: NextRequest
): Promise<Response> {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/api/')) {
    if (request.method === 'GET' && publicData.has(pathname)) {
      try {
        // Public marketing data only. No cookie, Authorization or service key is
        // forwarded; previews never receive production database credentials.
        const response = await fetch(
          `https://sikaschool.com${pathname}${search}`,
          {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(5000),
          }
        );
        if (!response.ok) throw new Error('Public content unavailable');
        return new Response(await response.text(), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-Robots-Tag': 'noindex, nofollow',
          },
        });
      } catch {
        return Response.json(
          { error: 'Contenu temporairement indisponible' },
          { status: 503 }
        );
      }
    }
    return Response.json(
      { error: 'Cette fonction est indisponible sur cet aperçu public.' },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      }
    );
  }
  if (privatePage.test(pathname))
    return NextResponse.redirect(new URL('/', request.url));
  const response = NextResponse.next();
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}
