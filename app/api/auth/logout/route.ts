import { NextResponse } from 'next/server';
import { signOut } from '@/auth';
import { originGuard } from '@/lib/api-access';

export async function POST(request: Request) {
  const originError = originGuard(request);
  if (originError) return originError;
  await signOut({ redirect: false });
  return NextResponse.json({ success: true });
}
