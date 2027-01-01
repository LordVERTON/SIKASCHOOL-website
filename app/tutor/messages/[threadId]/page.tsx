'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRealtimeThreadMessages } from '@/hooks/useRealtimeThreadMessages';
import { useRouter } from 'next/navigation';
import { acknowledgeMessages } from '@/lib/message-read';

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

export default function TutorThreadPage({
  params,
}: {
  params: Promise<{ threadId: string }>;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const [thread, setThread] = useState<Thread | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [threadId, setThreadId] = useState<string>('');
  const [editingSubject, setEditingSubject] = useState(false);
  const [subjectInput, setSubjectInput] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const loadThreadId = async () => {
      const resolvedParams = await params;
      setThreadId(resolvedParams.threadId);
    };
    loadThreadId();
  }, [params]);

  const fetchThread = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/tutor/messages/${threadId}`);

      if (!response.ok) {
        throw new Error('Failed to fetch thread');
      }

      const data = await response.json();
      setThread(data.thread);
      setMessages(data.messages || []);
      await acknowledgeMessages(
        `/api/tutor/messages/${threadId}/read`,
        data.messages || [],
        data.memberId
      );
    } catch (err) {
      console.error('Error fetching thread:', err);
      setError('Erreur lors du chargement de la conversation');
    } finally {
      setLoading(false);
    }
  }, [threadId]);

  useEffect(() => {
    if (threadId && user?.id) {
      fetchThread();
    }
  }, [threadId, user?.id, fetchThread]);

  useRealtimeThreadMessages({
    threadId: threadId || null,
    userId: user?.id,
    enabled: !!threadId && !!user?.id,
    onInvalidate: () => {
      void fetchThread();
    },
  });

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!newMessage.trim() || sending) return;

    try {
      setSending(true);
      const response = await fetch(`/api/tutor/messages/${threadId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: newMessage.trim(),
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to send message');
      }

      const data = await response.json();

      // Ajouter le nouveau message à la liste
      setMessages(prev => [...prev, data.message]);
      setNewMessage('');

      // Recharger les messages pour avoir les données complètes
      await fetchThread();
    } catch (err) {
      console.error('Error sending message:', err);
      setError("Erreur lors de l'envoi du message");
    } finally {
      setSending(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('fr-FR', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleEditSubject = async () => {
    if (!thread || !user?.id) return;
    if (!subjectInput.trim()) return;
    try {
      const res = await fetch(`/api/tutor/messages/${threadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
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
    if (!user?.id) return;
    try {
      setDeleting(true);
      const res = await fetch(`/api/tutor/messages/${threadId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        router.push('/tutor/messages');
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
      <div className="flex min-h-screen items-center justify-center">
        <div className="border-primary h-32 w-32 animate-spin rounded-full border-b-2"></div>
      </div>
    );
  }

  if (error || !thread) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h2 className="mb-4 text-2xl font-bold text-gray-900">Erreur</h2>
          <p className="mb-4 text-gray-600">
            {error || 'Conversation non trouvée'}
          </p>
          <button
            onClick={() => router.push('/tutor/messages')}
            className="bg-primary hover:bg-primary/90 rounded-lg px-4 py-2 text-white"
          >
            Retour aux messages
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6">
        <button
          onClick={() => router.push('/tutor/messages')}
          className="text-primary hover:text-primary/80 mb-4"
        >
          ← Retour aux messages
        </button>
        {!editingSubject ? (
          <h1 className="text-2xl font-bold text-gray-900">{thread.subject}</h1>
        ) : (
          <div className="flex items-center gap-2">
            <input
              value={subjectInput}
              onChange={e => setSubjectInput(e.target.value)}
              className="rounded-md border px-3 py-2"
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
        <div className="mt-3 flex items-center gap-3">
          {!editingSubject && (
            <button
              onClick={() => {
                setSubjectInput(thread.subject);
                setEditingSubject(true);
              }}
              className="rounded-md border px-4 py-2 hover:bg-gray-50"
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

      {/* Messages */}
      <div className="mb-6 rounded-lg border border-gray-200 bg-white shadow-sm">
        <div className="p-6">
          {messages.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-gray-500">
                Aucun message dans cette conversation
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map(message => (
                <div
                  key={message.id}
                  className={`flex ${message.sender?.role === 'TUTOR' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-xs rounded-lg px-4 py-2 lg:max-w-md ${
                      message.sender?.role === 'TUTOR'
                        ? 'bg-primary text-white'
                        : 'bg-gray-100 text-gray-900'
                    }`}
                  >
                    <p className="text-sm">{message.content}</p>
                    <p
                      className={`mt-1 text-xs ${
                        message.sender?.role === 'TUTOR'
                          ? 'text-primary-100'
                          : 'text-gray-500'
                      }`}
                    >
                      {formatDate(message.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Formulaire d'envoi */}
      <form
        onSubmit={handleSendMessage}
        className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
      >
        <div className="flex space-x-4">
          <div className="flex-1">
            <textarea
              value={newMessage}
              onChange={e => setNewMessage(e.target.value)}
              placeholder="Tapez votre message..."
              className="focus:ring-primary w-full resize-none rounded-lg border border-gray-300 px-4 py-3 focus:border-transparent focus:ring-2"
              rows={3}
              disabled={sending}
            />
          </div>
          <button
            type="submit"
            disabled={!newMessage.trim() || sending}
            className="bg-primary hover:bg-primary/90 rounded-lg px-6 py-3 text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sending ? 'Envoi...' : 'Envoyer'}
          </button>
        </div>
      </form>
    </div>
  );
}
