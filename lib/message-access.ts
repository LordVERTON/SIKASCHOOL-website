import 'server-only';
import { supabaseAdmin } from '@/lib/supabase';
import { AccessError, requireApiUser, requireUuid } from '@/lib/api-access';
import { getEffectiveStudentAccess } from '@/lib/student-access';
import {
  mercureThreadTopic,
  mercureUserTopic,
  publishMercureUpdate,
  publishUserMercureUpdate,
} from '@/lib/mercure';

export type MessageSpace = 'tutor' | 'student';
export type MessageActor = {
  accountId: string;
  memberId: string;
  space: MessageSpace;
};
const db = supabaseAdmin as any;
function text(value: unknown, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw new AccessError(400, 'Sujet ou contenu invalide');
  }
  return value.trim();
}

export async function messageActor(
  request: Request,
  space: MessageSpace
): Promise<MessageActor> {
  const user = await requireApiUser(
    request,
    space === 'tutor' ? ['TUTOR'] : ['STUDENT', 'PARENT']
  );
  const access =
    space === 'student' ? await getEffectiveStudentAccess(user) : null;
  if (space === 'student' && !access)
    throw new AccessError(403, 'Aucun élève autorisé lié à ce compte');
  return {
    accountId: user.id,
    memberId: access?.effectiveStudentId ?? user.id,
    space,
  };
}

/** Fail closed before reading thread contents or performing any mutation. */
export async function requireThread(actor: MessageActor, threadId: string) {
  requireUuid(threadId);
  const { data: participant, error } = await db
    .from('message_thread_participants')
    .select('thread_id')
    .eq('thread_id', threadId)
    .eq('user_id', actor.memberId)
    .maybeSingle();
  if (error) throw new Error('Membership unavailable');
  if (!participant) throw new AccessError(403, 'Accès refusé');
  const { data: thread, error: threadError } = await db
    .from('message_threads')
    .select('id, subject, created_at, updated_at, is_active')
    .eq('id', threadId)
    .eq('is_active', true)
    .maybeSingle();
  if (threadError) throw new Error('Thread unavailable');
  if (!thread) throw new AccessError(404, 'Conversation indisponible');
  return thread;
}

function profileDto(profile: any) {
  return profile
    ? {
        id: profile.id,
        name: `${profile.first_name || ''} ${profile.last_name || ''}`.trim(),
        email: profile.email,
        avatar: profile.avatar_url || '/images/user/user-01.png',
        role: profile.role,
      }
    : null;
}

function messageDto(message: any, sender?: any) {
  return {
    id: message.id,
    content: message.content,
    senderId: message.sender_id,
    createdAt: message.created_at,
    isRead: message.is_read,
    ...(sender !== undefined ? { sender: profileDto(sender) } : {}),
  };
}

export async function listThreads(actor: MessageActor) {
  const { data: memberships, error } = await db
    .from('message_thread_participants')
    .select('thread_id')
    .eq('user_id', actor.memberId);
  if (error) throw new Error('Membership unavailable');
  const ids = (memberships || []).map((p: any) => p.thread_id);
  if (!ids.length) return { threads: [], count: 0 };
  const { data: threads, error: threadError } = await db
    .from('message_threads')
    .select('id, subject, created_at, updated_at')
    .in('id', ids)
    .eq('is_active', true)
    .order('updated_at', { ascending: false });
  if (threadError) throw new Error('Threads unavailable');
  const details = await Promise.all(
    (threads || []).map(async (thread: any) => {
      const [last, unread, members] = await Promise.all([
        db
          .from('messages')
          .select('id, content, sender_id, created_at, is_read')
          .eq('thread_id', thread.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        db
          .from('messages')
          .select('id', { count: 'exact', head: true })
          .eq('thread_id', thread.id)
          .eq('is_read', false)
          .neq('sender_id', actor.memberId),
        db
          .from('message_thread_participants')
          .select('user_id')
          .eq('thread_id', thread.id)
          .neq('user_id', actor.memberId),
      ]);
      if (last.error || unread.error || members.error)
        throw new Error('Thread details unavailable');
      let other = null;
      const otherIds = (members.data || []).map((p: any) => p.user_id);
      if (otherIds.length) {
        const { data, error: profileError } = await db
          .from('profiles')
          .select('id, first_name, last_name, email, avatar_url, role')
          .in('id', otherIds)
          .limit(1);
        if (profileError) throw new Error('Profile unavailable');
        other = profileDto(data?.[0]);
      }
      return {
        id: thread.id,
        subject: thread.subject,
        [actor.space === 'tutor' ? 'student' : 'tutor']: other,
        lastMessage: last.data ? messageDto(last.data) : null,
        unreadCount: unread.count || 0,
        createdAt: thread.created_at,
        updatedAt: thread.updated_at,
      };
    })
  );
  return { threads: details, count: details.length };
}

export async function readThread(actor: MessageActor, threadId: string) {
  const thread = await requireThread(actor, threadId);
  const { data: messages, error } = await db
    .from('messages')
    .select('id, content, sender_id, created_at, is_read')
    .eq('thread_id', threadId)
    .order('created_at', { ascending: true });
  if (error) throw new Error('Messages unavailable');
  const ids = [...new Set((messages || []).map((m: any) => m.sender_id))];
  let profiles: any[] = [];
  if (ids.length) {
    const result = await db
      .from('profiles')
      .select('id, first_name, last_name, email, avatar_url, role')
      .in('id', ids);
    if (result.error) throw new Error('Profiles unavailable');
    profiles = result.data || [];
  }
  return {
    thread: {
      id: thread.id,
      subject: thread.subject,
      createdAt: thread.created_at,
      updatedAt: thread.updated_at,
      isActive: thread.is_active,
    },
    messages: (messages || []).map((m: any) =>
      messageDto(m, profiles.find(p => p.id === m.sender_id) || null)
    ),
    // The browser uses this server-resolved identity to mark only received messages read.
    memberId: actor.memberId,
  };
}

export async function createThread(actor: MessageActor, body: any) {
  const subject = text(body?.subject, 255);
  const content = text(body?.content, 10000);
  const requested =
    body?.participantIds ??
    (body?.tutorId && actor.space === 'student' ? [body.tutorId] : null);
  if (!Array.isArray(requested) || !requested.length || requested.length > 20) {
    throw new AccessError(400, 'Participants invalides');
  }
  requested.forEach(requireUuid);
  const recipients = [...new Set<string>(requested)].filter(
    id => id !== actor.memberId
  );
  if (!recipients.length) throw new AccessError(400, 'Participants invalides');
  // The RPC rechecks the actor, family link and active assignments inside the transaction.
  const { data, error } = await db.rpc('create_authorized_message_thread', {
    p_actor_id: actor.accountId,
    p_member_id: actor.memberId,
    p_recipients: recipients,
    p_subject: subject,
    p_content: content,
  });
  if (error) {
    if (error.code === '42501')
      throw new AccessError(403, 'Participants non autorisés');
    throw new Error('Thread creation failed');
  }
  await publishMercureUpdate(
    [
      mercureThreadTopic(data.thread.id),
      ...[actor.memberId, ...recipients].map(id => mercureUserTopic(id)),
    ],
    {
      type: 'message',
      action: 'thread-created',
      userId: actor.memberId,
      threadId: data.thread.id,
    }
  );
  return {
    success: true,
    thread: data.thread,
    message: data.message,
    threadId: data.thread.id,
    messageId: data.message.id,
  };
}

export async function sendMessage(
  actor: MessageActor,
  threadId: string,
  body: any
) {
  const thread = await requireThread(actor, threadId);
  const content = text(body?.content, 10000);
  const { data: members, error: memberError } = await db
    .from('message_thread_participants')
    .select('user_id')
    .eq('thread_id', threadId)
    .neq('user_id', actor.memberId);
  if (memberError) throw new Error('Membership unavailable');
  const { data: message, error } = await db
    .from('messages')
    .insert({
      thread_id: threadId,
      sender_id: actor.memberId,
      content,
      is_read: false,
    })
    .select('id, content, sender_id, created_at, is_read')
    .single();
  if (error) throw new Error('Message creation failed');
  const recipients = (members || []).map((p: any) => p.user_id);
  if (recipients.length) {
    const result = await db.from('notifications').insert(
      recipients.map((id: string) => ({
        user_id: id,
        type: 'MESSAGE',
        title: 'Nouveau message',
        message: `Nouveau message : ${thread.subject}`,
        data: { thread_id: threadId, sender_id: actor.memberId },
      }))
    );
    // The message is already durable: never invite a duplicate send on notification failure.
    if (result.error) console.error('Message notification failed');
  }
  await publishMercureUpdate(
    [
      mercureThreadTopic(threadId),
      ...[actor.accountId, actor.memberId, ...recipients].map(id =>
        mercureUserTopic(id)
      ),
    ],
    { type: 'message', action: 'created', userId: actor.memberId, threadId }
  );
  return { success: true, message: messageDto(message) };
}

export async function renameThread(
  actor: MessageActor,
  threadId: string,
  body: any
) {
  await requireThread(actor, threadId);
  const subject = text(body?.subject, 255);
  const { data, error } = await db
    .from('message_threads')
    .update({ subject })
    .eq('id', threadId)
    .eq('is_active', true)
    .select('id, subject')
    .single();
  if (error) throw new Error('Thread update failed');
  return { success: true, thread: data };
}

export async function deleteThread(actor: MessageActor, threadId: string) {
  await requireThread(actor, threadId);
  const { error } = await db
    .from('message_threads')
    .delete()
    .eq('id', threadId);
  if (error) throw new Error('Thread deletion failed');
  return { success: true };
}

export async function markThreadRead(
  actor: MessageActor,
  threadId: string,
  body: any
) {
  await requireThread(actor, threadId);
  const ids = body?.messageIds;
  if (!Array.isArray(ids) || !ids.length || ids.length > 2000)
    throw new AccessError(400, 'Messages invalides');
  ids.forEach(requireUuid);
  const { data, error } = await db
    .from('messages')
    .update({ is_read: true })
    .eq('thread_id', threadId)
    .in('id', ids)
    .neq('sender_id', actor.memberId)
    .eq('is_read', false)
    .select('id');
  if (error) throw new Error('Read acknowledgement failed');
  if (data?.length)
    await publishUserMercureUpdate([actor.accountId, actor.memberId], {
      type: 'message',
      action: 'read',
      userId: actor.memberId,
      threadId,
    });
  return { success: true };
}
