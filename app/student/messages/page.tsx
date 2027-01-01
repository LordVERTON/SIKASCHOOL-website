'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRealtimeMessageThreadsInbox } from '@/hooks/useRealtimeMessageThreadsInbox';

interface MessageThread {
  id: string;
  subject: string;
  tutor: {
    id: string;
    name: string;
    email: string;
    avatar: string;
  } | null;
  lastMessage: {
    id: string;
    content: string;
    senderId: string;
    createdAt: string;
    isRead: boolean;
  } | null;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export default function StudentMessages() {
  const { user } = useAuth();
  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [participants, setParticipants] = useState<
    { id: string; name: string; email: string; avatar: string }[]
  >([]);
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [creating, setCreating] = useState(false);

  const loadThreads = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/student/messages', {
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        setThreads(data.threads || []);
      } else {
        setError('Erreur lors du chargement des messages');
      }
    } catch (err) {
      console.error('Erreur lors du chargement des messages:', err);
      setError('Erreur lors du chargement des messages');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  useRealtimeMessageThreadsInbox({
    userId: user?.id,
    enabled: !!user?.id,
    onInvalidate: () => {
      void loadThreads();
    },
  });

  const openNewModal = async () => {
    try {
      setIsNewOpen(true);
      setParticipantsLoading(true);
      const res = await fetch('/api/student/assigned-tutors', {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        setParticipants(
          (data.tutors || []).map((t: any) => ({
            id: t.id,
            name: t.name,
            email: t.email,
            avatar: t.avatar,
          }))
        );
      } else {
        setError('Erreur lors du chargement des tuteurs assignés');
      }
    } catch {
      setError('Erreur lors du chargement des tuteurs assignés');
    } finally {
      setParticipantsLoading(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !content.trim() || selectedIds.length === 0) return;
    try {
      setCreating(true);
      const res = await fetch('/api/student/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          subject: subject.trim(),
          content: content.trim(),
          participantIds: selectedIds,
        }),
      });
      if (res.ok) {
        // refresh list
        const list = await fetch('/api/student/messages', {
          credentials: 'include',
        });
        if (list.ok) {
          const data = await list.json();
          setThreads(data.threads || []);
        }
        // reset and close
        setIsNewOpen(false);
        setSelectedIds([]);
        setSubject('');
        setContent('');
      } else {
        setError('Erreur lors de la création de la conversation');
      }
    } catch {
      setError('Erreur lors de la création de la conversation');
    } finally {
      setCreating(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = Math.floor(
      (now.getTime() - date.getTime()) / (1000 * 60 * 60)
    );

    if (diffInHours < 1) {
      return "À l'instant";
    } else if (diffInHours < 24) {
      return `Il y a ${diffInHours}h`;
    } else if (diffInHours < 48) {
      return 'Hier';
    } else {
      return date.toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
      });
    }
  };

  const truncateContent = (content: string, maxLength: number = 100) => {
    if (content.length <= maxLength) return content;
    return content.substring(0, maxLength) + '...';
  };

  return (
    <>
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="mb-2 text-3xl font-bold text-gray-900">Messages</h1>
          <p className="text-gray-600">
            Gérez vos conversations avec vos tuteurs
          </p>
          <div className="mt-4">
            <button
              onClick={openNewModal}
              className="bg-primary hover:bg-primary/90 rounded-lg px-4 py-2 text-white"
            >
              Nouveau message
            </button>
          </div>
        </div>

        {/* Tuteur IA permanent - toujours épinglé en haut */}
        <Link
          href="/student/messages/ai-tutor"
          className="border-primary/40 from-primary/10 via-primary/5 mb-6 block rounded-lg border bg-gradient-to-r to-transparent p-6 shadow-sm transition-shadow hover:shadow-md"
        >
          <div className="flex items-start space-x-4">
            <div className="flex-shrink-0">
              <div className="from-primary to-primary/70 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br shadow-md">
                <svg
                  className="h-7 w-7 text-white"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
                  />
                </svg>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-semibold text-gray-900">Sika AI</h3>
                <span className="bg-primary/15 text-primary inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium">
                  Tuteur permanent · 24/7
                </span>
                <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                  En ligne
                </span>
              </div>
              <p className="mt-1 text-sm text-gray-700">
                Pose tes questions techniques, fais corriger un devoir à partir
                d'une photo, demande une fiche de révision ou une explication
                détaillée.
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full border border-gray-200 bg-white px-2 py-1 text-gray-600">
                  Exercices
                </span>
                <span className="rounded-full border border-gray-200 bg-white px-2 py-1 text-gray-600">
                  Correction de photos
                </span>
                <span className="rounded-full border border-gray-200 bg-white px-2 py-1 text-gray-600">
                  Fiches de révision
                </span>
                <span className="rounded-full border border-gray-200 bg-white px-2 py-1 text-gray-600">
                  Explications
                </span>
              </div>
            </div>
            <div className="flex-shrink-0 self-center">
              <span className="bg-primary inline-flex items-center rounded-lg px-3 py-2 text-sm font-medium text-white">
                Ouvrir →
              </span>
            </div>
          </div>
        </Link>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="border-primary h-8 w-8 animate-spin rounded-full border-b-2"></div>
          </div>
        ) : error ? (
          <div className="py-12 text-center">
            <p className="text-red-600">{error}</p>
          </div>
        ) : threads.length === 0 ? (
          <div className="py-12 text-center">
            <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center rounded-full bg-gray-100">
              <svg
                className="h-12 w-12 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                />
              </svg>
            </div>
            <h3 className="mb-2 text-lg font-medium text-gray-900">
              Aucun message
            </h3>
            <p className="text-gray-500">
              Vous n'avez pas encore de conversations avec vos tuteurs.
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
            <div className="divide-y divide-gray-200">
              {threads.map(thread => (
                <Link
                  key={thread.id}
                  href={`/student/messages/${thread.id}`}
                  className="block p-6 transition-colors hover:bg-gray-50"
                >
                  <div className="flex items-start space-x-4">
                    {/* Avatar du tuteur */}
                    <div className="flex-shrink-0">
                      {thread.tutor?.avatar ? (
                        <Image
                          src={thread.tutor.avatar}
                          alt={thread.tutor.name}
                          width={48}
                          height={48}
                          className="rounded-full"
                        />
                      ) : (
                        <div className="bg-primary/10 flex h-12 w-12 items-center justify-center rounded-full">
                          <span className="text-primary text-lg font-medium">
                            {thread.tutor?.name?.charAt(0) || '?'}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Contenu du thread */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <h3 className="truncate text-lg font-medium text-gray-900">
                          {thread.tutor?.name || 'Tuteur inconnu'}
                        </h3>
                        <div className="flex items-center space-x-2">
                          {thread.unreadCount > 0 && (
                            <span className="bg-primary inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium text-white">
                              {thread.unreadCount}
                            </span>
                          )}
                          <span className="text-sm text-gray-500">
                            {formatDate(thread.updatedAt)}
                          </span>
                        </div>
                      </div>

                      <p className="mt-1 text-sm font-medium text-gray-900">
                        {thread.subject}
                      </p>

                      {thread.lastMessage && (
                        <p className="mt-1 text-sm text-gray-600">
                          {truncateContent(thread.lastMessage.content)}
                        </p>
                      )}

                      <div className="mt-2 flex items-center text-sm text-gray-500">
                        <span>{thread.tutor?.email}</span>
                      </div>
                    </div>

                    {/* Indicateur de message non lu */}
                    {thread.unreadCount > 0 && (
                      <div className="flex-shrink-0">
                        <div className="bg-primary h-3 w-3 rounded-full"></div>
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Modal Nouvelle conversation */}
      <Modal open={isNewOpen} onClose={() => setIsNewOpen(false)}>
        <h3 className="mb-4 text-lg font-semibold text-black dark:text-white">
          Nouvelle conversation
        </h3>
        <form onSubmit={handleCreateThread} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm">Sujet</label>
            <input
              value={subject}
              onChange={e => setSubject(e.target.value)}
              className="border-stroke dark:border-strokedark dark:bg-blacksection w-full rounded-md border px-3 py-2"
              placeholder="Sujet de la conversation"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Message</label>
            <textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              className="border-stroke dark:border-strokedark dark:bg-blacksection w-full resize-none rounded-md border p-3"
              rows={3}
              placeholder="Votre message initial"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm">Choisir des tuteurs</label>
            {participantsLoading ? (
              <p className="text-waterloo text-sm">Chargement...</p>
            ) : participants.length === 0 ? (
              <p className="text-waterloo text-sm">Aucun tuteur assigné</p>
            ) : (
              <div className="divide-stroke dark:divide-strokedark border-stroke dark:border-strokedark max-h-48 divide-y overflow-y-auto rounded-md border">
                {participants.map(p => (
                  <label key={p.id} className="flex items-center gap-3 p-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(p.id)}
                      onChange={() => toggleSelect(p.id)}
                    />
                    <span className="text-sm">
                      {p.name} <span className="text-waterloo">{p.email}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsNewOpen(false)}
              className="rounded-md border px-4 py-2"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={
                creating ||
                !subject.trim() ||
                !content.trim() ||
                selectedIds.length === 0
              }
              className="bg-primary rounded-md px-4 py-2 text-white disabled:opacity-50"
            >
              {creating ? 'Création...' : 'Créer'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

// New conversation modal
// Simple inline modal implementation
// Placed after default export to keep file self-contained
function Modal({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  // Prevent background scroll when modal is open
  useEffect(() => {
    if (!open) return;
    const { body } = document;
    const previousOverflow = body.style.overflow;
    const previousTouchAction = body.style.touchAction as string;
    body.style.overflow = 'hidden';
    body.style.touchAction = 'none';
    return () => {
      body.style.overflow = previousOverflow;
      body.style.touchAction = previousTouchAction || '';
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
        onTouchMove={e => {
          // Prevent background from scrolling on mobile while allowing modal content to scroll
          e.preventDefault();
        }}
      />
      <div
        className="border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection relative z-10 max-h-[80vh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-lg border bg-white p-6"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {children}
      </div>
    </div>
  );
}

// Augment the page with the modal JSX by rendering it via a wrapper component override
// We monkey-patch render by exporting a Client Component that includes the modal
// This is minimal and keeps current structure
