import { auth } from '@/auth';
import { NextResponse, type NextMiddleware } from 'next/server';
import { isPublicPreview } from '@/lib/public-preview';
import { publicPreviewResponse } from '@/lib/preview-policy';

// Auth.js's overloads also cover Pages API and getServerSideProps. At runtime
// this is the same middleware adapter previously exported directly as proxy.
const authenticatedProxy = auth as unknown as NextMiddleware;
export const proxy: NextMiddleware = (request, event) => {
  if (isPublicPreview) return publicPreviewResponse(request);
  // Keep the existing API guards and signed webhooks in charge outside previews.
  if (request.nextUrl.pathname.startsWith('/api/')) return NextResponse.next();
  return authenticatedProxy(request, event);
};

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|images|public|fonts|logos).*)',
  ],
};
