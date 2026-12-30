import {
  requireApiUser,
  AccessError,
  accessErrorResponse,
} from '@/lib/api-access';
import { getEffectiveStudentAccess } from '@/lib/student-access';

export async function GET(request: Request) {
  try {
    const user = await requireApiUser(request, ['PARENT']);
    const access = await getEffectiveStudentAccess(user);
    return Response.json(
      { linkedStudent: access?.linkedStudent ?? null },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return accessErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiUser(request, ['PARENT']);
    // Knowing a student's e-mail is never proof of a family relationship.
    // No lookup: response cannot enumerate student accounts or alter existing links.
    throw new AccessError(
      403,
      'Le rattachement doit être validé par un administrateur SikaSchool.'
    );
  } catch (error) {
    return accessErrorResponse(error);
  }
}
