'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import Dialog from '@/components/Common/Dialog';
import Alert from '@/components/Common/Alert';
import { useLanguage } from '@/context/LanguageContext';
import { supabaseBrowser } from '@/lib/supabase-browser';

export default function LogoutAllDevices() {
  const router = useRouter();
  const { t } = useLanguage();
  const titleId = useId();
  const descriptionId = useId();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const labels = t.auth.logoutAll;

  const handleConfirm = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      try {
        await supabaseBrowser.auth.signOut({ scope: 'local' });
      } catch {
        // The server still revokes every Supabase session below.
      }
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ all: true }),
      });
      if (!response.ok) throw new Error('logout failed');
      setOpen(false);
      router.push('/auth/signin');
      router.refresh();
    } catch {
      setError(labels.error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <div>
          <label className="text-sm font-medium text-black dark:text-white">
            {labels.button}
          </label>
          <p className="text-waterloo dark:text-manatee text-xs">
            {labels.description}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
          className="border-stroke text-primary dark:border-strokedark shrink-0 rounded-md border px-4 py-2 transition hover:opacity-90"
        >
          {labels.button}
        </button>
      </div>

      <Dialog
        isOpen={open}
        onClose={() => {
          if (!loading) setOpen(false);
        }}
        labelledBy={titleId}
        describedBy={descriptionId}
        className="sika-dialog-compact"
      >
        <div className="dark:bg-blacksection relative w-full max-w-md rounded-lg bg-white p-6 shadow-2xl">
          <h2
            id={titleId}
            className="mb-4 text-xl font-semibold text-black dark:text-white"
          >
            {labels.confirmTitle}
          </h2>
          <p
            id={descriptionId}
            className="text-waterloo dark:text-manatee mb-6 text-sm"
          >
            {labels.confirmMessage}
          </p>
          {error && <Alert className="mb-4">{error}</Alert>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={loading}
              className="border-stroke dark:border-strokedark rounded-md border px-4 py-2 text-sm text-black transition hover:opacity-90 disabled:opacity-60 dark:text-white"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={loading}
              className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
            >
              {loading ? labels.pending : labels.confirm}
            </button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
