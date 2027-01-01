'use client';

import Link from 'next/link';
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import { acknowledgeMessages } from '@/lib/message-read';
import { useRealtimeThreadMessages } from '@/hooks/useRealtimeThreadMessages';

interface Message {
  id: string;
  content: string;
  senderId: string;
  sender: {
    id: string;
    name: string;
    email: string;
    avatar: string;
    role: string;
  } | null;
  createdAt: string;
  isRead: boolean;
}

interface Thread {
  id: string;
  subject: string;
  createdAt: string;
  updatedAt: string;
  isActive: boolean;
}

export default function MessageThread({
  params,
}: {
  params: Promise<{ threadId: string }>;
}) {
  const { user } = useAuth();
  const _router = useRouter();
  const [resolvedThreadId, setResolvedThreadId] = useState<string | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [editingSubject, setEditingSubject] = useState(false);
  const [subjectInput, setSubjectInput] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void params.then(p => {
      if (!cancelled) setResolvedThreadId(p.threadId);
    });
    return () => {
      cancelled = true;
    };
  }, [params]);

  const loadThread = useCallback(async () => {
    if (!resolvedThreadId) return;
    try {
      setLoading(true);
      const response = await fetch(
        `/api/student/messages/${resolvedThreadId}`,
        {
          credentials: 'include',
        }
      );

      if (response.ok) {
        const data = await response.json();
        setThread(data.thread);
        setMessages(data.messages || []);
        await acknowledgeMessages(
          `/api/student/messages/${resolvedThreadId}/read`,
          data.messages || [],
          data.memberId
        );
      } else {
        setError('Erreur lors du chargement de la conversation');
      }
    } catch (err) {
      console.error('Erreur lors du chargement de la conversation:', err);
      setError('Erreur lors du chargement de la conversation');
    } finally {
      setLoading(false);
    }
  }, [resolvedThreadId]);

  useEffect(() => {
    void loadThread();
  }, [loadThread]);

  useRealtimeThreadMessages({
    threadId: resolvedThreadId,
    userId: user?.id,
    enabled: !!resolvedThreadId && !!user?.id,
    onInvalidate: () => {
      void loadThread();
    },
  });

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || sending || !resolvedThreadId) return;

    try {
      setSending(true);
      const response = await fetch(
        `/api/student/messages/${resolvedThreadId}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({ content: newMessage.trim() }),
        }
      );

      if (response.ok) {
        // Message envoyé: recharger le thread pour rafraîchir immédiatement l'affichage
        setNewMessage('');
        const refreshed = await fetch(
          `/api/student/messages/${resolvedThreadId}`,
          { credentials: 'include' }
        );
        if (refreshed.ok) {
          const refreshedData = await refreshed.json();
          setThread(refreshedData.thread);
          setMessages(refreshedData.messages || []);
        }
        try {
          _router.refresh();
        } catch {}
      } else {
        setError("Erreur lors de l'envoi du message");
      }
    } catch (err) {
      console.error("Erreur lors de l'envoi du message:", err);
      setError("Erreur lors de l'envoi du message");
    } finally {
      setSending(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60);

    if (diffInHours < 1) {
      return "À l'instant";
    } else if (diffInHours < 24) {
      return date.toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } else if (diffInHours < 48) {
      return 'Hier';
    } else {
      return date.toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
      });
    }
  };

  const handleEditSubject = async () => {
    if (!thread || !resolvedThreadId) return;
    if (!subjectInput.trim()) return;
    try {
      const res = await fetch(`/api/student/messages/${resolvedThreadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ subject: subjectInput.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        setThread(prev =>
          prev ? { ...prev, subject: data.thread.subject } : prev
        );
        setEditingSubject(false);
      } else {
        setError('Erreur lors de la mise à jour du sujet');
      }
    } catch {
      setError('Erreur lors de la mise à jour du sujet');
    }
  };

  const handleDeleteThread = async () => {
    if (!thread || deleting || !resolvedThreadId) return;
    try {
      setDeleting(true);
      const res = await fetch(`/api/student/messages/${resolvedThreadId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.ok) {
        _router.push('/student/messages');
      } else {
        setError('Erreur lors de la suppression de la conversation');
      }
    } catch {
      setError('Erreur lors de la suppression de la conversation');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <main className="pt-15 pb-20 lg:pb-25 xl:pb-30">
        <div className="max-w-c-1315 mx-auto px-4 md:px-8 xl:px-0">
          <div className="flex items-center justify-center py-8">
            <div className="border-primary h-8 w-8 animate-spin rounded-full border-b-2"></div>
            <span className="text-waterloo dark:text-manatee ml-2 text-sm">
              Chargement de la conversation...
            </span>
          </div>
        </div>
      </main>
    );
  }

  if (error || !thread) {
    return (
      <main className="pt-15 pb-20 lg:pb-25 xl:pb-30">
        <div className="max-w-c-1315 mx-auto px-4 md:px-8 xl:px-0">
          <div className="py-8 text-center">
            <p className="text-red-600 dark:text-red-400">
              {error || 'Conversation non trouvée'}
            </p>
            <Link
              href="/student/messages"
              className="text-primary mt-4 inline-block hover:opacity-90"
            >
              ← Retour aux messages
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="pt-15 pb-20 lg:pb-25 xl:pb-30">
      <div className="max-w-c-1315 mx-auto px-4 md:px-8 xl:px-0">
        {/* Header */}
        <div className="animate_top">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link
                href="/student/messages"
                className="text-primary hover:opacity-90"
              >
                ← Retour
              </Link>
              <div>
                {!editingSubject ? (
                  <h1 className="xl:text-sectiontitle3 text-3xl font-bold text-black dark:text-white">
                    {thread.subject}
                  </h1>
                ) : (
                  <div className="flex items-center gap-2">
                    <input
                      value={subjectInput}
                      onChange={e => setSubjectInput(e.target.value)}
                      className="border-stroke dark:border-strokedark dark:bg-blacksection rounded-md border px-3 py-2"
                      placeholder="Sujet de la conversation"
                    />
                    <button
                      onClick={handleEditSubject}
                      className="bg-primary rounded-md px-3 py-2 text-white"
                    >
                      Enregistrer
                    </button>
                    <button
                      onClick={() => setEditingSubject(false)}
                      className="rounded-md border px-3 py-2"
                    >
                      Annuler
                    </button>
                  </div>
                )}
                <p className="text-para2 text-waterloo dark:text-manatee mt-2">
                  Conversation créée le{' '}
                  {new Date(thread.createdAt).toLocaleDateString('fr-FR')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {!editingSubject && (
                <button
                  onClick={() => {
                    setSubjectInput(thread.subject);
                    setEditingSubject(true);
                  }}
                  className="rounded-md border px-4 py-2 hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  Modifier le sujet
                </button>
              )}
              <button
                onClick={handleDeleteThread}
                disabled={deleting}
                className="rounded-md border border-red-600 px-4 py-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                {deleting ? 'Suppression...' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="animate_top border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection mt-10 rounded-lg border bg-white">
          <div className="border-stroke dark:border-strokedark border-b p-6">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 flex h-10 w-10 items-center justify-center rounded-full">
                <span className="text-primary text-lg font-medium">T</span>
              </div>
              <div>
                <h2 className="text-lg font-semibold text-black dark:text-white">
                  Tuteur
                </h2>
                <p className="text-waterloo dark:text-manatee text-sm">
                  Conversation créée le{' '}
                  {new Date(thread.createdAt).toLocaleDateString('fr-FR')}
                </p>
              </div>
            </div>
          </div>

          {/* Messages List */}
          <div className="max-h-96 space-y-4 overflow-y-auto p-6">
            {messages.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-waterloo dark:text-manatee">
                  Aucun message dans cette conversation
                </p>
              </div>
            ) : (
              messages.map(message => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${message.sender?.role === 'STUDENT' ? 'flex-row-reverse' : ''}`}
                >
                  <div className="bg-primary/10 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full">
                    <span className="text-primary text-sm font-medium">
                      {message.sender?.role === 'STUDENT' ? 'M' : 'T'}
                    </span>
                  </div>
                  <div
                    className={`flex-1 ${message.sender?.role === 'STUDENT' ? 'text-right' : ''}`}
                  >
                    <div
                      className={`rounded-lg p-3 ${
                        message.sender?.role === 'STUDENT'
                          ? 'bg-primary text-white'
                          : 'bg-gray-100 dark:bg-gray-800'
                      }`}
                    >
                      <p className="text-sm">{message.content}</p>
                    </div>
                    <p
                      className={`text-waterloo dark:text-manatee mt-1 text-xs ${
                        message.sender?.role === 'STUDENT' ? 'text-right' : ''
                      }`}
                    >
                      {message.sender?.name || 'Utilisateur'} •{' '}
                      {formatDate(message.createdAt)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Message Composer */}
          <div className="border-stroke dark:border-strokedark border-t p-6">
            <form onSubmit={handleSendMessage} className="flex gap-3">
              <div className="flex-1">
                <textarea
                  value={newMessage}
                  onChange={e => setNewMessage(e.target.value)}
                  placeholder="Tapez votre message..."
                  className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full resize-none rounded-lg border p-3 focus:ring-2 focus:outline-none"
                  rows={3}
                  disabled={sending}
                />
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={!newMessage.trim() || sending}
                  className="bg-primary rounded-lg px-4 py-2 text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sending ? 'Envoi...' : 'Envoyer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
