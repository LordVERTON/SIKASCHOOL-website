import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin as supabase } from '@/lib/supabase';
import { getUserSession } from '@/lib/auth';
import { canAccessAdminFeatures } from '@/lib/admin-permissions';
import { sendStudentTutorAssignmentEmail } from '@/lib/registration-emails';
import { originGuard } from '@/lib/api-access';

export async function POST(request: NextRequest) {
  const originError = originGuard(request);
  if (originError) return originError;
  try {
    const user = await getUserSession();
    if (!user || !canAccessAdminFeatures(user)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { tutorId, studentId, notes } = await request.json();

    if (!tutorId || !studentId) {
      return NextResponse.json(
        { error: 'tutorId et studentId sont requis' },
        { status: 400 }
      );
    }

    // Vérifier que le tuteur existe et a le bon rôle
    const { data: tutor, error: tutorError } = await supabase
      .from('profiles')
      .select('id, email, first_name, last_name, role')
      .eq('id', tutorId)
      .single();

    if (tutorError || !tutor) {
      return NextResponse.json({ error: 'Tuteur non trouvé' }, { status: 404 });
    }

    // Vérifier que c'est un tuteur normal ou Daniel Verton spécifiquement
    if (
      tutor.role !== 'TUTOR' &&
      !(
        tutor.role === 'ADMIN' && tutor.email === 'daniel.verton@sikaschool.com'
      )
    ) {
      return NextResponse.json(
        { error: 'Rôle invalide pour ce tuteur' },
        { status: 400 }
      );
    }

    // Vérifier que l'étudiant existe et a le bon rôle
    const { data: student, error: studentError } = await supabase
      .from('profiles')
      .select('id, email, first_name, last_name, role')
      .eq('id', studentId)
      .eq('role', 'STUDENT')
      .single();

    if (studentError || !student) {
      return NextResponse.json(
        { error: 'Étudiant non trouvé ou rôle invalide' },
        { status: 404 }
      );
    }

    // Vérifier si l'assignation existe déjà
    const { data: existingAssignment, error: _checkError } = await supabase
      .from('tutor_student_assignments')
      .select('id, is_active')
      .eq('tutor_id', tutorId)
      .eq('student_id', studentId)
      .single();

    if (existingAssignment) {
      if (existingAssignment.is_active) {
        return NextResponse.json(
          { error: 'Cette assignation existe déjà' },
          { status: 409 }
        );
      } else {
        // Réactiver l'assignation existante
        const { data: updatedAssignment, error: updateError } = await supabase
          .from('tutor_student_assignments')
          .update({
            is_active: true,
            assigned_by: user.id,
            notes: notes || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingAssignment.id)
          .select()
          .single();

        if (updateError) {
          console.error(
            "Erreur lors de la réactivation de l'assignation:",
            updateError
          );
          return NextResponse.json(
            { error: "Erreur lors de la réactivation de l'assignation" },
            { status: 500 }
          );
        }

        // Créer une notification pour l'étudiant lors de la réactivation
        const tutorName =
          [tutor.first_name, tutor.last_name].filter(Boolean).join(' ') ||
          'votre tuteur';
        await supabase.from('notifications').insert({
          user_id: studentId,
          type: 'TUTOR_ASSIGNMENT',
          title: 'Tuteur réassigné',
          message: `Votre tuteur ${tutorName} a été réassigné à votre compte. Connectez-vous à votre espace étudiant pour réserver une nouvelle séance.`,
          data: {
            tutor_id: tutorId,
            tutor_name: tutorName,
            assignment_id: updatedAssignment.id,
            notes: notes || null,
            assigned_by: user.id,
            assigned_at: new Date().toISOString(),
            is_reactivation: true,
          },
          is_read: false,
        } as any);

        void sendStudentTutorAssignmentEmail({
          studentEmail: student.email,
          studentFirstName: student.first_name || '',
          tutorName,
        });

        return NextResponse.json({
          message: 'Assignation réactivée avec succès',
          assignment: updatedAssignment,
        });
      }
    }

    // Créer une nouvelle assignation
    const { data: newAssignment, error: insertError } = await supabase
      .from('tutor_student_assignments')
      .insert({
        tutor_id: tutorId,
        student_id: studentId,
        assigned_by: user.id,
        notes: notes || null,
        is_active: true,
      })
      .select()
      .single();

    if (insertError) {
      console.error(
        "Erreur lors de la création de l'assignation:",
        insertError
      );
      return NextResponse.json(
        { error: "Erreur lors de la création de l'assignation" },
        { status: 500 }
      );
    }

    // Créer une notification pour l'étudiant
    const tutorName =
      [tutor.first_name, tutor.last_name].filter(Boolean).join(' ') ||
      'votre tuteur';
    const { error: notificationError } = await supabase
      .from('notifications')
      .insert({
        user_id: studentId,
        type: 'TUTOR_ASSIGNMENT',
        title: 'Nouveau tuteur assigné',
        message: `Un nouveau tuteur vous a été assigné : ${tutorName}. Connectez-vous à votre espace étudiant pour réserver une nouvelle séance.`,
        data: {
          tutor_id: tutorId,
          tutor_name: tutorName,
          assignment_id: newAssignment.id,
          notes: notes || null,
          assigned_by: user.id,
          assigned_at: new Date().toISOString(),
        },
        is_read: false,
      } as any);

    if (notificationError) {
      console.error(
        "❌ Erreur lors de la création de la notification d'assignation:",
        notificationError
      );
    }

    void sendStudentTutorAssignmentEmail({
      studentEmail: student.email,
      studentFirstName: student.first_name || '',
      tutorName,
    });

    return NextResponse.json({
      message: 'Assignation créée avec succès',
      assignment: newAssignment,
    });
  } catch (error) {
    console.error('Erreur dans POST /api/admin/assignments/assign:', error);
    return NextResponse.json(
      { error: 'Erreur interne du serveur' },
      { status: 500 }
    );
  }
}
