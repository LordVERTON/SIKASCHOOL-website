import {
  AccessError,
  accessErrorResponse,
  requireApiUser,
  requireUuid,
} from '@/lib/api-access';
import { supabaseAdmin } from '@/lib/supabase';

/** Use only after checking the family relationship; an e-mail match is insufficient. */
export async function POST(request: Request) {
  try {
    const user = await requireApiUser(request, ['ADMIN']);
    const body = await request.json().catch(() => null);
    requireUuid(body?.parentId);
    requireUuid(body?.studentId);
    if (
      typeof body?.reason !== 'string' ||
      body.reason.trim().length < 10 ||
      body.reason.length > 500
    ) {
      throw new AccessError(
        400,
        'Indiquez la référence de la validation du lien familial (10 à 500 caractères).'
      );
    }
    const { error } = await (supabaseAdmin as any).rpc('approve_family_link', {
      p_actor_id: user.id,
      p_parent_id: body.parentId,
      p_student_id: body.studentId,
      p_reason: body.reason.trim(),
    });
    if (error) {
      if (error.code === '42501')
        throw new AccessError(403, 'Validation non autorisée');
      if (error.code === '23505')
        throw new AccessError(
          409,
          'Un lien familial existe déjà ; aucun lien modifié.'
        );
      if (error.code === '22023')
        throw new AccessError(400, 'Comptes ou validation invalides');
      throw new Error('Family link unavailable');
    }
    return Response.json(
      { success: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return accessErrorResponse(error);
  }
}
