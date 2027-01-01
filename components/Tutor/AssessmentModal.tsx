'use client';

import { useState } from 'react';

interface AssessmentModalProps {
  open: boolean;
  onClose: () => void;
  sessionId: string | null;
  studentId: string | null;
  sessionLabel?: string;
  onSuccess?: () => void;
}

export default function AssessmentModal({
  open,
  onClose,
  sessionId,
  studentId,
  sessionLabel,
  onSuccess,
}: AssessmentModalProps) {
  const [form, setForm] = useState({
    concentration: 3,
    participation: 3,
    preparation: 3,
    improvement: 3,
    retention: 3,
    comprehension: 3,
    time_management: 3,
    collaboration: 3,
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const Range = ({
    name,
    label,
  }: {
    name: keyof typeof form;
    label: string;
  }) => (
    <div>
      <label className="text-waterloo dark:text-manatee mb-1 block text-sm">
        {label}
      </label>
      <input
        type="range"
        min={1}
        max={5}
        value={form[name]}
        onChange={e => setForm({ ...form, [name]: parseInt(e.target.value) })}
        className="w-full"
      />
      <div className="text-waterloo text-right text-xs">{form[name]}/5</div>
    </div>
  );

  const submit = async () => {
    if (!sessionId || !studentId) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/tutor/session-assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ sessionId, studentId, ...form }),
      });
      if (!res.ok) throw new Error('Échec de l’enregistrement');
      onClose();
      onSuccess && onSuccess();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="border-stroke dark:border-strokedark dark:bg-blacksection w-full max-w-3xl rounded-lg border bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-black dark:text-white">
            {sessionLabel || 'Évaluation de la séance'}
          </h2>
          <button
            onClick={onClose}
            className="text-waterloo dark:text-manatee hover:text-black dark:hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Range name="concentration" label="Niveau de concentration" />
          <Range name="participation" label="Participation" />
          <Range name="preparation" label="Niveau de préparation" />
          <Range name="improvement" label="Amélioration" />
          <Range name="retention" label="Rétention d’information" />
          <Range name="comprehension" label="Compréhension globale" />
          <Range name="time_management" label="Gestion de temps" />
          <Range name="collaboration" label="Collaboration (en groupe)" />
        </div>

        <div className="mt-4">
          <label className="text-waterloo dark:text-manatee mb-1 block text-sm">
            Notes
          </label>
          <textarea
            value={form.notes}
            onChange={e => setForm({ ...form, notes: e.target.value })}
            className="border-stroke dark:border-strokedark dark:bg-blacksection w-full rounded border p-2"
            rows={4}
          />
        </div>

        {error && <div className="mt-3 text-sm text-red-600">{error}</div>}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="border-stroke dark:border-strokedark rounded-md border px-4 py-2 text-black dark:text-white"
          >
            Annuler
          </button>
          <button
            onClick={submit}
            disabled={saving}
            className="bg-primary rounded-md px-4 py-2 text-white disabled:opacity-50"
          >
            {saving ? 'Enregistrement…' : 'Valider la session'}
          </button>
        </div>
      </div>
    </div>
  );
}
