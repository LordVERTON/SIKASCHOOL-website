'use client';

import { useState, useEffect } from 'react';

interface Tutor {
  id: string;
  name: string;
}

interface CreateSessionModalProps {
  date?: string | null;
  tutors: Tutor[];
  preselectedTutorId?: string | null;
  onClose: () => void;
  onSuccess: () => void;
}

const HOURS = Array.from({ length: 24 }, (_, index) =>
  String(index).padStart(2, '0')
);
const QUARTER_HOURS = ['00', '15', '30', '45'];

export default function CreateSessionModal({
  date,
  tutors,
  preselectedTutorId,
  onClose,
  onSuccess,
}: CreateSessionModalProps) {
  const [selectedTutor, setSelectedTutor] = useState('');
  const [subject, setSubject] = useState('');
  const [duration, setDuration] = useState(60);
  const [sessionDate, setSessionDate] = useState('');
  const [sessionTime, setSessionTime] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (date) {
      setSessionDate(date);
    } else {
      // Date par défaut : aujourd'hui
      const today = new Date();
      setSessionDate(today.toISOString().split('T')[0]);
    }
  }, [date]);

  useEffect(() => {
    if (preselectedTutorId && tutors.some(t => t.id === preselectedTutorId)) {
      setSelectedTutor(preselectedTutorId);
    }
  }, [preselectedTutorId, tutors]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const startedAt = `${sessionDate}T${sessionTime}:00`;

      const response = await fetch('/api/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          tutorId: selectedTutor,
          subject,
          duration,
          startedAt,
        }),
      });

      if (response.ok) {
        onSuccess();
        onClose();
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Erreur lors de la création de la séance');
      }
    } catch {
      setError('Erreur de connexion');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={onClose}
      onTouchMove={e => e.preventDefault()}
    >
      <div
        className="dark:bg-blacksection max-h-[80vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-lg bg-white p-6"
        style={{ WebkitOverflowScrolling: 'touch' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-black dark:text-white">
            Demander une séance
          </h3>
          <button className="text-waterloo dark:text-manatee" onClick={onClose}>
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-black dark:text-white">
              Tuteur
            </label>
            <select
              value={selectedTutor}
              onChange={e => setSelectedTutor(e.target.value)}
              className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
              required
            >
              <option value="">Sélectionner un tuteur</option>
              {tutors.map(tutor => (
                <option key={tutor.id} value={tutor.id}>
                  {tutor.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-black dark:text-white">
              Matière
            </label>
            <input
              type="text"
              value={subject}
              onChange={e => setSubject(e.target.value)}
              className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
              placeholder="Ex: Mathématiques, Physique..."
              required
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-black dark:text-white">
              Durée (minutes)
            </label>
            <select
              value={duration}
              onChange={e => setDuration(Number(e.target.value))}
              className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
            >
              <option value={30}>30 minutes</option>
              <option value={60}>1 heure</option>
              <option value={90}>1h30</option>
              <option value={120}>2 heures</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-black dark:text-white">
              Date
            </label>
            <input
              type="date"
              value={sessionDate}
              onChange={e => setSessionDate(e.target.value)}
              className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-black dark:text-white">
              Heure
            </label>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <select
                value={sessionTime.split(':')[0] || ''}
                onChange={e => {
                  const minutes = sessionTime.split(':')[1] || '00';
                  setSessionTime(`${e.target.value}:${minutes}`);
                }}
                className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
                required
                aria-label="Heure"
              >
                <option value="">HH</option>
                {HOURS.map(hour => (
                  <option key={hour} value={hour}>
                    {hour}
                  </option>
                ))}
              </select>
              <span className="text-lg font-semibold text-black dark:text-white">
                :
              </span>
              <select
                value={sessionTime.split(':')[1] || ''}
                onChange={e => {
                  const hour = sessionTime.split(':')[0] || '08';
                  setSessionTime(`${hour}:${e.target.value}`);
                }}
                className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
                required
                aria-label="Minutes"
              >
                <option value="">MM</option>
                {QUARTER_HOURS.map(minutes => (
                  <option key={minutes} value={minutes}>
                    {minutes}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && <div className="text-sm text-red-600">{error}</div>}

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="border-stroke flex-1 rounded-lg border px-4 py-2 text-black transition hover:bg-gray-50 dark:text-white dark:hover:bg-gray-800"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading}
              className="bg-primary flex-1 rounded-lg px-4 py-2 text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {loading ? 'Création...' : 'Demander la séance'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
