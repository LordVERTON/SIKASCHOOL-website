'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { TUTOR_SUBJECTS } from '@/lib/tutor-subjects';
import LogoutAllDevices from '@/components/Auth/LogoutAllDevices';

interface TutorProfileData {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  avatar: string;
  phone?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  country?: string;
  dateOfBirth?: string | null;
  createdAt: string;
  timezone: string;
  language: string;
  bio: string;
  subjects: string[];
  experienceYears: number;
  preferences?: { theme?: 'light' | 'dark' | 'system' };
  notifications?: { email: boolean; push: boolean; sms: boolean };
  passwordUpdatedAt?: string | null;
}

function getPasswordLastUpdateLabel(value?: string | null): string {
  if (!value) return 'Dernière modification inconnue';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Dernière modification inconnue';
  const diffMs = Date.now() - date.getTime();
  const day = 24 * 60 * 60 * 1000;
  if (diffMs < day) return "Dernière modification aujourd'hui";
  const days = Math.floor(diffMs / day);
  if (days < 30)
    return `Dernière modification il y a ${days} jour${days > 1 ? 's' : ''}`;
  const months = Math.floor(days / 30);
  if (months < 12) return `Dernière modification il y a ${months} mois`;
  const years = Math.floor(months / 12);
  return `Dernière modification il y a ${years} an${years > 1 ? 's' : ''}`;
}

function getPasswordLastUpdateTooltip(value?: string | null): string {
  if (!value) return 'Date exacte indisponible';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date exacte indisponible';
  return `Dernière modification le ${date.toLocaleDateString('fr-FR')} à ${date.toLocaleTimeString(
    'fr-FR',
    {
      hour: '2-digit',
      minute: '2-digit',
    }
  )}`;
}

export default function TutorProfile() {
  const router = useRouter();
  const [profile, setProfile] = useState<TutorProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [twoFactorPhoneMasked, setTwoFactorPhoneMasked] = useState<
    string | null
  >(null);
  const [twilioConfigured, setTwilioConfigured] = useState(true);
  const [showTwoFactorSetup, setShowTwoFactorSetup] = useState(false);
  const [twoFactorPhoneInput, setTwoFactorPhoneInput] = useState('');
  const [twoFactorCodeInput, setTwoFactorCodeInput] = useState('');
  const [twoFactorLoading, setTwoFactorLoading] = useState(false);
  const [twoFactorMessage, setTwoFactorMessage] = useState<string | null>(null);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [dangerConfirm, setDangerConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [subjectOptions, setSubjectOptions] = useState<string[]>([
    ...TUTOR_SUBJECTS,
  ]);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const res = await fetch('/api/tutor/profile', {
          credentials: 'include',
          cache: 'no-store',
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Erreur ${res.status}`);
        }
        setProfile(await res.json());
      } catch (e: any) {
        setError(e.message || 'Erreur de chargement du profil');
      } finally {
        setLoading(false);
      }
    };
    void loadProfile();
  }, []);

  useEffect(() => {
    const loadTwoFactor = async () => {
      try {
        const res = await fetch('/api/tutor/profile/2fa', {
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = await res.json();
        setTwoFactorEnabled(Boolean(data.enabled));
        setTwoFactorPhoneMasked(
          typeof data.phoneMasked === 'string' ? data.phoneMasked : null
        );
        setTwilioConfigured(Boolean(data.twilioConfigured ?? true));
      } catch {
        // ignore
      }
    };
    void loadTwoFactor();
  }, []);

  useEffect(() => {
    const loadSubjectOptions = async () => {
      try {
        const res = await fetch('/api/tutor-subjects?includeCatalog=true', {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.subjects) && data.subjects.length > 0) {
          setSubjectOptions(data.subjects);
        }
      } catch {
        // Keep the local catalog if the shared subject API is unavailable.
      }
    };

    void loadSubjectOptions();
  }, []);

  const handleSaveProfile = async () => {
    if (!profile) return;
    setSaveMessage(null);
    setError(null);
    setSaving(true);
    try {
      const payload = {
        firstName: profile.firstName,
        lastName: profile.lastName,
        email: profile.email,
        phone: profile.phone || '',
        address: profile.address || '',
        city: profile.city || '',
        postalCode: profile.postalCode || '',
        country: profile.country || '',
        dateOfBirth: profile.dateOfBirth || null,
        timezone: profile.timezone,
        language: profile.language,
        bio: profile.bio,
        subjects: profile.subjects,
        experienceYears: profile.experienceYears,
        preferences: profile.preferences,
        notifications: profile.notifications,
      };
      const res = await fetch('/api/tutor/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Échec de la sauvegarde');
      }
      setSaveMessage('Profil mis à jour avec succès.');
    } catch (e: any) {
      setError(e.message || 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !profile) return;

    setAvatarError(null);
    setSaveMessage(null);

    if (!file.type.startsWith('image/')) {
      setAvatarError('Choisissez une image valide.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Image trop lourde. Taille maximale: 5 Mo.');
      return;
    }

    const formData = new FormData();
    formData.append('avatar', file);
    setAvatarUploading(true);
    try {
      const res = await fetch('/api/tutor/profile/avatar', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Impossible de changer la photo.');
      }
      setProfile({ ...profile, avatar: data.avatar });
      setSaveMessage('Photo de profil mise à jour.');
    } catch (e: any) {
      setAvatarError(e.message || 'Erreur lors de l’envoi de la photo.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handlePasswordUpdate = async () => {
    setPasswordMessage(null);
    setPasswordError(null);
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('Tous les champs mot de passe sont requis.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError(
        'Le nouveau mot de passe doit contenir au moins 8 caractères.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('La confirmation du mot de passe ne correspond pas.');
      return;
    }
    setPasswordLoading(true);
    try {
      const res = await fetch('/api/tutor/profile/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPasswordError(
          data?.error || 'Échec de la mise à jour du mot de passe.'
        );
        return;
      }
      setPasswordMessage('Mot de passe mis à jour avec succès.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordForm(false);
    } catch {
      setPasswordError('Erreur réseau lors de la mise à jour du mot de passe.');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleTwoFactorSendCode = async () => {
    setTwoFactorError(null);
    setTwoFactorMessage(null);
    if (!twoFactorPhoneInput.trim()) {
      setTwoFactorError(
        'Entrez un numéro au format international, ex: +33612345678'
      );
      return;
    }
    setTwoFactorLoading(true);
    try {
      const res = await fetch('/api/tutor/profile/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'send_setup_code',
          phone: twoFactorPhoneInput,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTwoFactorError(data?.error || 'Impossible d’envoyer le code SMS.');
        return;
      }
      setTwoFactorMessage(data?.message || 'Code SMS envoyé.');
    } catch {
      setTwoFactorError('Erreur réseau lors de l’envoi du code.');
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const handleTwoFactorVerify = async () => {
    setTwoFactorError(null);
    setTwoFactorMessage(null);
    if (!twoFactorCodeInput.trim()) {
      setTwoFactorError('Entrez le code reçu par SMS.');
      return;
    }
    setTwoFactorLoading(true);
    try {
      const res = await fetch('/api/tutor/profile/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'verify_setup_code',
          phone: twoFactorPhoneInput,
          code: twoFactorCodeInput,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTwoFactorError(data?.error || 'Code invalide.');
        return;
      }
      if (data?.reloginRequired) {
        setTwoFactorMessage('Reconnectez-vous pour finaliser l’activation.');
        router.push('/auth/signin');
        router.refresh();
        return;
      }
      setTwoFactorEnabled(true);
      setTwoFactorPhoneMasked(twoFactorPhoneInput);
      setTwoFactorMessage('Double authentification SMS activée avec succès');
      setShowTwoFactorSetup(false);
      setTwoFactorCodeInput('');
    } catch {
      setTwoFactorError('Erreur réseau lors de la vérification.');
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const handleTwoFactorDisable = async () => {
    setTwoFactorError(null);
    setTwoFactorMessage(null);
    setTwoFactorLoading(true);
    try {
      const res = await fetch('/api/tutor/profile/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'disable' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTwoFactorError(
          data?.error || 'Impossible de désactiver la double authentification'
        );
        return;
      }
      setTwoFactorEnabled(false);
      setShowTwoFactorSetup(false);
      setTwoFactorCodeInput('');
      setTwoFactorMessage('Double authentification SMS désactivée');
    } catch {
      setTwoFactorError('Erreur réseau lors de la désactivation.');
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const handleDangerDeactivate = async () => {
    if (dangerConfirm.trim().toUpperCase() !== 'SUPPRIMER') return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch('/api/tutor/profile', {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Impossible de désactiver le compte.');
      }
      router.push('/auth/signin');
      router.refresh();
    } catch (e: any) {
      setError(e.message || 'Erreur lors de la désactivation.');
    } finally {
      setDeleting(false);
    }
  };

  const preferences = [
    {
      id: 'language',
      label: 'Langue',
      value: profile?.language === 'en' ? 'English' : 'Français',
      options: ['Français', 'English'],
    },
    {
      id: 'timezone',
      label: 'Fuseau horaire',
      value: profile?.timezone || 'Europe/Paris',
      options: ['Europe/Paris', 'Europe/London', 'America/New_York'],
    },
    {
      id: 'theme',
      label: 'Thème',
      value:
        profile?.preferences?.theme === 'light'
          ? 'Clair'
          : profile?.preferences?.theme === 'dark'
            ? 'Sombre'
            : 'Système',
      options: ['Clair', 'Sombre', 'Système'],
    },
  ];

  const notificationSettings = [
    {
      id: 'email',
      label: 'Notifications par e-mail',
      description: 'Recevoir des notifications par e-mail',
      enabled: profile?.notifications?.email ?? true,
    },
    {
      id: 'push',
      label: 'Notifications push',
      description: 'Recevoir des notifications dans le navigateur',
      enabled: profile?.notifications?.push ?? true,
    },
    {
      id: 'sms',
      label: 'Notifications SMS',
      description: 'Recevoir des notifications par SMS',
      enabled: profile?.notifications?.sms ?? false,
    },
  ];

  if (loading) {
    return (
      <div className="pt-15 pb-20 lg:pb-25 xl:pb-30">
        <div className="max-w-c-1315 mx-auto px-4 md:px-8 xl:px-0">
          <div className="animate_top mx-auto text-center">
            <h1 className="xl:text-sectiontitle3 text-3xl font-bold text-black dark:text-white">
              Chargement du profil…
            </h1>
          </div>
        </div>
      </div>
    );
  }

  if (error && !profile) {
    return (
      <div className="pt-15 pb-20 lg:pb-25 xl:pb-30">
        <div className="max-w-c-1315 mx-auto px-4 md:px-8 xl:px-0">
          <div className="animate_top mx-auto text-center">
            <h1 className="xl:text-sectiontitle3 text-3xl font-bold text-black dark:text-white">
              Mon profil
            </h1>
            <p className="text-para2 text-waterloo dark:text-manatee mt-4">
              {error}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) return null;

  return (
    <div className="pt-15 pb-20 lg:pb-25 xl:pb-30">
      <div className="max-w-c-1315 mx-auto px-4 md:px-8 xl:px-0">
        <div className="animate_top">
          <h1 className="xl:text-sectiontitle3 text-3xl font-bold text-black dark:text-white">
            Mon profil
          </h1>
          <p className="text-para2 text-waterloo dark:text-manatee mt-4">
            Gérez vos préférences et informations personnelles.
          </p>
        </div>

        {(error || saveMessage) && (
          <div
            className={`mt-4 rounded-md p-3 text-sm ${error ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}
          >
            {error || saveMessage}
          </div>
        )}

        <div className="mt-10 grid gap-7.5 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <div className="animate_top border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection rounded-lg border bg-white p-7.5">
              <div className="text-center">
                <input
                  ref={avatarInputRef}
                  id="profile-avatar"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  aria-label="Changer la photo de profil"
                  onChange={handleAvatarChange}
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarUploading}
                  className="group bg-primary/20 hover:ring-primary/40 focus:ring-primary relative mx-auto mb-4 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full ring-2 ring-transparent transition focus:ring-2 focus:outline-none disabled:cursor-wait disabled:opacity-70"
                  aria-label="Changer la photo de profil"
                  title="Changer la photo de profil"
                >
                  {profile.avatar ? (
                    <Image
                      src={profile.avatar}
                      alt={profile.fullName || 'Photo de profil'}
                      width={96}
                      height={96}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-primary text-3xl font-bold">
                      {profile.fullName
                        .split(' ')
                        .map(n => n[0])
                        .join('') || 'T'}
                    </span>
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 transition group-hover:opacity-100 group-focus:opacity-100">
                    {avatarUploading ? (
                      <span className="text-xs font-medium">Envoi...</span>
                    ) : (
                      <svg
                        aria-hidden="true"
                        className="h-6 w-6"
                        viewBox="0 0 24 24"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M4 8.75A2.75 2.75 0 0 1 6.75 6h1.7l1.08-1.62A2 2 0 0 1 11.2 3.5h1.6a2 2 0 0 1 1.66.88L15.55 6h1.7A2.75 2.75 0 0 1 20 8.75v8.5A2.75 2.75 0 0 1 17.25 20H6.75A2.75 2.75 0 0 1 4 17.25v-8.5Z"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M12 16.25a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Z"
                          stroke="currentColor"
                          strokeWidth="1.8"
                        />
                      </svg>
                    )}
                  </span>
                </button>
                {avatarError && (
                  <p className="mb-4 text-sm text-red-600 dark:text-red-400">
                    {avatarError}
                  </p>
                )}

                <h2 className="mb-2 text-xl font-semibold text-black dark:text-white">
                  {profile.fullName}
                </h2>
                <p className="text-waterloo dark:text-manatee mb-4">
                  {profile.email}
                </p>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-waterloo dark:text-manatee">
                      Rôle:
                    </span>
                    <span className="text-black dark:text-white">Tuteur</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-waterloo dark:text-manatee">
                      Membre depuis:
                    </span>
                    <span className="text-black dark:text-white">
                      {new Date(profile.createdAt).toLocaleDateString('fr-FR', {
                        month: 'long',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>

                <button className="border-stroke text-primary dark:border-strokedark mt-6 w-full rounded-md border px-4 py-2 transition hover:opacity-90">
                  Modifier le profil
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="space-y-6">
              <div className="animate_top border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection rounded-lg border bg-white p-7.5">
                <h3 className="mb-6 text-lg font-semibold text-black dark:text-white">
                  Informations personnelles
                </h3>

                <div className="grid gap-6 md:grid-cols-2">
                  <div>
                    <label
                      htmlFor="profile-first-name"
                      className="mb-2 block text-sm font-medium text-black dark:text-white"
                    >
                      Prénom
                    </label>
                    <input
                      id="profile-first-name"
                      type="text"
                      value={profile.firstName}
                      onChange={e =>
                        setProfile({ ...profile, firstName: e.target.value })
                      }
                      className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-last-name"
                      className="mb-2 block text-sm font-medium text-black dark:text-white"
                    >
                      Nom
                    </label>
                    <input
                      id="profile-last-name"
                      type="text"
                      value={profile.lastName}
                      onChange={e =>
                        setProfile({ ...profile, lastName: e.target.value })
                      }
                      className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label
                      htmlFor="profile-email"
                      className="mb-2 block text-sm font-medium text-black dark:text-white"
                    >
                      E-mail
                    </label>
                    <input
                      id="profile-email"
                      type="email"
                      value={profile.email}
                      onChange={e =>
                        setProfile({ ...profile, email: e.target.value })
                      }
                      className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-phone"
                      className="mb-2 block text-sm font-medium text-black dark:text-white"
                    >
                      Téléphone
                    </label>
                    <input
                      id="profile-phone"
                      type="tel"
                      value={profile.phone || ''}
                      onChange={e =>
                        setProfile({ ...profile, phone: e.target.value })
                      }
                      className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-city"
                      className="mb-2 block text-sm font-medium text-black dark:text-white"
                    >
                      Ville
                    </label>
                    <input
                      id="profile-city"
                      type="text"
                      value={profile.city || ''}
                      onChange={e =>
                        setProfile({ ...profile, city: e.target.value })
                      }
                      className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label
                      htmlFor="profile-bio"
                      className="mb-2 block text-sm font-medium text-black dark:text-white"
                    >
                      Bio
                    </label>
                    <textarea
                      id="profile-bio"
                      rows={4}
                      value={profile.bio}
                      onChange={e =>
                        setProfile({ ...profile, bio: e.target.value })
                      }
                      className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <p
                      id="profile-subjects-label"
                      className="mb-3 block text-sm font-medium text-black dark:text-white"
                    >
                      Matières enseignées
                    </p>
                    <div
                      role="group"
                      aria-labelledby="profile-subjects-label"
                      className="grid gap-3 sm:grid-cols-2"
                    >
                      {subjectOptions.map(subject => {
                        const checked = profile.subjects.includes(subject);
                        return (
                          <label
                            key={subject}
                            className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition ${
                              checked
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-stroke text-waterloo hover:border-primary/50 dark:border-strokedark dark:text-manatee'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={e => {
                                const nextSubjects = e.target.checked
                                  ? [...profile.subjects, subject]
                                  : profile.subjects.filter(
                                      item => item !== subject
                                    );
                                setProfile({
                                  ...profile,
                                  subjects: nextSubjects,
                                });
                              }}
                              className="border-stroke text-primary focus:ring-primary h-4 w-4 rounded"
                            />
                            <span>{subject}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex justify-end">
                  <button
                    onClick={handleSaveProfile}
                    disabled={saving}
                    className="bg-primary rounded-md px-6 py-2 font-medium text-white transition hover:opacity-90 disabled:opacity-60"
                  >
                    {saving ? 'Sauvegarde...' : 'Sauvegarder'}
                  </button>
                </div>
              </div>

              <div className="animate_top border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection rounded-lg border bg-white p-7.5">
                <h3 className="mb-6 text-lg font-semibold text-black dark:text-white">
                  Préférences
                </h3>
                <div className="space-y-4">
                  {preferences.map(pref => (
                    <div
                      key={pref.id}
                      className="flex items-center justify-between"
                    >
                      <div>
                        <label
                          htmlFor={`pref-${pref.id}`}
                          className="text-sm font-medium text-black dark:text-white"
                        >
                          {pref.label}
                        </label>
                        <p className="text-waterloo dark:text-manatee text-xs">
                          Valeur actuelle: {pref.value}
                        </p>
                      </div>
                      <select
                        id={`pref-${pref.id}`}
                        className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection rounded-lg border p-2 focus:ring-2 focus:outline-none"
                        value={
                          pref.id === 'language'
                            ? profile.language === 'en'
                              ? 'English'
                              : 'Français'
                            : pref.id === 'timezone'
                              ? profile.timezone
                              : profile.preferences?.theme === 'light'
                                ? 'Clair'
                                : profile.preferences?.theme === 'dark'
                                  ? 'Sombre'
                                  : 'Système'
                        }
                        onChange={e => {
                          const value = e.target.value;
                          if (pref.id === 'language')
                            setProfile({
                              ...profile,
                              language: value === 'English' ? 'en' : 'fr',
                            });
                          if (pref.id === 'timezone')
                            setProfile({ ...profile, timezone: value });
                          if (pref.id === 'theme') {
                            const theme =
                              value === 'Clair'
                                ? 'light'
                                : value === 'Sombre'
                                  ? 'dark'
                                  : 'system';
                            setProfile({
                              ...profile,
                              preferences: { ...profile.preferences, theme },
                            });
                          }
                        }}
                      >
                        {pref.options.map(option => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="animate_top border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection rounded-lg border bg-white p-7.5">
                <h3 className="mb-6 text-lg font-semibold text-black dark:text-white">
                  Notifications
                </h3>
                <div className="space-y-4">
                  {notificationSettings.map(setting => (
                    <div
                      key={setting.id}
                      className="flex items-center justify-between"
                    >
                      <div>
                        <label
                          htmlFor={`notification-${setting.id}`}
                          className="text-sm font-medium text-black dark:text-white"
                        >
                          {setting.label}
                        </label>
                        <p className="text-waterloo dark:text-manatee text-xs">
                          {setting.description}
                        </p>
                      </div>
                      <label className="relative inline-flex cursor-pointer items-center">
                        <input
                          id={`notification-${setting.id}`}
                          type="checkbox"
                          checked={Boolean(
                            (profile.notifications as any)?.[setting.id]
                          )}
                          onChange={e =>
                            setProfile({
                              ...profile,
                              notifications: {
                                ...(profile.notifications || {
                                  email: true,
                                  push: true,
                                  sms: false,
                                }),
                                [setting.id]: e.target.checked,
                              },
                            })
                          }
                          className="peer sr-only"
                        />
                        <div className="peer-focus:ring-primary/20 dark:peer-focus:ring-primary/20 peer peer-checked:bg-primary h-6 w-11 rounded-full bg-gray-200 peer-focus:ring-4 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white dark:border-gray-600 dark:bg-gray-700"></div>
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              <div className="animate_top border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection rounded-lg border bg-white p-7.5">
                <h3 className="mb-6 text-lg font-semibold text-black dark:text-white">
                  Sécurité
                </h3>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-sm font-medium text-black dark:text-white">
                        Mot de passe
                      </label>
                      <p
                        className="text-waterloo dark:text-manatee text-xs"
                        title={getPasswordLastUpdateTooltip(
                          profile.passwordUpdatedAt
                        )}
                      >
                        {getPasswordLastUpdateLabel(profile.passwordUpdatedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPasswordForm(prev => !prev);
                        setPasswordMessage(null);
                        setPasswordError(null);
                      }}
                      className="border-stroke text-primary dark:border-strokedark rounded-md border px-4 py-2 transition hover:opacity-90"
                    >
                      Modifier
                    </button>
                  </div>

                  {showPasswordForm && (
                    <div className="border-stroke dark:border-strokedark rounded-lg border p-4">
                      <div className="grid gap-3 md:grid-cols-3">
                        <div>
                          <label
                            htmlFor="profile-current-password"
                            className="mb-1 block text-sm font-medium text-black dark:text-white"
                          >
                            Mot de passe actuel
                          </label>
                          <div className="relative">
                            <input
                              id="profile-current-password"
                              type={showCurrentPassword ? 'text' : 'password'}
                              value={currentPassword}
                              onChange={e => setCurrentPassword(e.target.value)}
                              className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 pr-20 focus:ring-2 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowCurrentPassword(v => !v)}
                              className="text-primary absolute top-1/2 right-3 -translate-y-1/2 text-xs hover:underline"
                            >
                              {showCurrentPassword ? 'Masquer' : 'Afficher'}
                            </button>
                          </div>
                        </div>
                        <div>
                          <label
                            htmlFor="profile-new-password"
                            className="mb-1 block text-sm font-medium text-black dark:text-white"
                          >
                            Nouveau mot de passe
                          </label>
                          <div className="relative">
                            <input
                              id="profile-new-password"
                              type={showNewPassword ? 'text' : 'password'}
                              value={newPassword}
                              onChange={e => setNewPassword(e.target.value)}
                              className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 pr-20 focus:ring-2 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewPassword(v => !v)}
                              className="text-primary absolute top-1/2 right-3 -translate-y-1/2 text-xs hover:underline"
                            >
                              {showNewPassword ? 'Masquer' : 'Afficher'}
                            </button>
                          </div>
                        </div>
                        <div>
                          <label
                            htmlFor="profile-confirm-password"
                            className="mb-1 block text-sm font-medium text-black dark:text-white"
                          >
                            Confirmer le mot de passe
                          </label>
                          <div className="relative">
                            <input
                              id="profile-confirm-password"
                              type={showConfirmPassword ? 'text' : 'password'}
                              value={confirmPassword}
                              onChange={e => setConfirmPassword(e.target.value)}
                              className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 pr-20 focus:ring-2 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword(v => !v)}
                              className="text-primary absolute top-1/2 right-3 -translate-y-1/2 text-xs hover:underline"
                            >
                              {showConfirmPassword ? 'Masquer' : 'Afficher'}
                            </button>
                          </div>
                        </div>
                      </div>
                      {passwordError && (
                        <p className="mt-3 text-sm text-red-600 dark:text-red-400">
                          {passwordError}
                        </p>
                      )}
                      {passwordMessage && (
                        <p className="mt-3 text-sm text-green-600 dark:text-green-400">
                          {passwordMessage}
                        </p>
                      )}
                      <div className="mt-4 flex justify-end">
                        <button
                          type="button"
                          onClick={handlePasswordUpdate}
                          disabled={passwordLoading}
                          className="bg-primary rounded-md px-5 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-60"
                        >
                          {passwordLoading ? 'Mise à jour...' : 'Enregistrer'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-sm font-medium text-black dark:text-white">
                        Authentification à deux facteurs
                      </label>
                      <p className="text-waterloo dark:text-manatee text-xs">
                        Ajoutez une couche de sécurité supplémentaire
                      </p>
                      {twoFactorEnabled && (
                        <p className="text-waterloo dark:text-manatee mt-1 text-xs">
                          Activée par SMS
                          {twoFactorPhoneMasked
                            ? ` (${twoFactorPhoneMasked})`
                            : ''}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (twoFactorEnabled) {
                          void handleTwoFactorDisable();
                          return;
                        }
                        setShowTwoFactorSetup(prev => !prev);
                        setTwoFactorError(null);
                        setTwoFactorMessage(null);
                      }}
                      className="border-stroke text-primary dark:border-strokedark rounded-md border px-4 py-2 transition hover:opacity-90"
                    >
                      {twoFactorEnabled ? 'Désactiver' : 'Activer'}
                    </button>
                  </div>
                  {twoFactorEnabled && twoFactorError && (
                    <p className="text-xs text-red-600 dark:text-red-400">
                      {twoFactorError}
                    </p>
                  )}
                  {!twilioConfigured && (
                    <p className="text-xs text-red-600 dark:text-red-400">
                      Twilio n&apos;est pas configuré sur le serveur. Ajoutez
                      les variables d&apos;environnement requises.
                    </p>
                  )}
                  {!twoFactorEnabled && showTwoFactorSetup && (
                    <div className="border-stroke dark:border-strokedark rounded-lg border p-4">
                      <div className="grid gap-3 md:grid-cols-3">
                        <div>
                          <label
                            htmlFor="profile-2fa-phone"
                            className="mb-1 block text-sm font-medium text-black dark:text-white"
                          >
                            Numéro de téléphone (SMS)
                          </label>
                          <input
                            id="profile-2fa-phone"
                            type="tel"
                            value={twoFactorPhoneInput}
                            onChange={e =>
                              setTwoFactorPhoneInput(e.target.value)
                            }
                            className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
                          />
                        </div>
                        <div className="flex items-end">
                          <button
                            type="button"
                            onClick={handleTwoFactorSendCode}
                            disabled={twoFactorLoading}
                            className="border-stroke text-primary dark:border-strokedark rounded-md border px-4 py-2 transition hover:opacity-90 disabled:opacity-60"
                          >
                            Envoyer code
                          </button>
                        </div>
                        <div>
                          <label
                            htmlFor="profile-2fa-code"
                            className="mb-1 block text-sm font-medium text-black dark:text-white"
                          >
                            Code SMS
                          </label>
                          <input
                            id="profile-2fa-code"
                            type="text"
                            inputMode="numeric"
                            value={twoFactorCodeInput}
                            onChange={e =>
                              setTwoFactorCodeInput(
                                e.target.value.replace(/\D/g, '').slice(0, 6)
                              )
                            }
                            className="border-stroke focus:ring-primary dark:border-strokedark dark:bg-blacksection w-full rounded-lg border p-3 focus:ring-2 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={handleTwoFactorVerify}
                          disabled={twoFactorLoading}
                          className="bg-primary rounded-md px-5 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-60"
                        >
                          Vérifier et activer
                        </button>
                      </div>
                      {twoFactorError && (
                        <p className="mt-3 text-sm text-red-600 dark:text-red-400">
                          {twoFactorError}
                        </p>
                      )}
                      {twoFactorMessage && (
                        <p className="mt-3 text-sm text-green-600 dark:text-green-400">
                          {twoFactorMessage}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="border-stroke dark:border-strokedark border-t pt-4">
                    <LogoutAllDevices />
                  </div>
                </div>
              </div>

              <div className="animate_top rounded-lg border border-red-200 bg-red-50 p-7.5 dark:border-red-800 dark:bg-red-900/20">
                <h3 className="mb-4 text-lg font-semibold text-red-800 dark:text-red-200">
                  Zone de danger
                </h3>
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="profile-danger-confirm"
                      className="text-sm font-medium text-red-800 dark:text-red-200"
                    >
                      Supprimer le compte
                    </label>
                    <p
                      id="profile-danger-confirm-help"
                      className="text-xs text-red-600 dark:text-red-300"
                    >
                      Cette action est irréversible. Tapez SUPPRIMER pour
                      confirmer.
                    </p>
                  </div>
                  <input
                    id="profile-danger-confirm"
                    value={dangerConfirm}
                    onChange={e => setDangerConfirm(e.target.value)}
                    aria-describedby="profile-danger-confirm-help"
                    placeholder="Tapez SUPPRIMER"
                    className="w-full rounded-lg border border-red-300 px-3 py-2 text-sm"
                  />
                  <div className="flex justify-end">
                    <button
                      className="rounded-md border border-red-300 px-4 py-2 text-red-600 transition hover:opacity-90 disabled:opacity-50 dark:border-red-700 dark:text-red-400"
                      onClick={handleDangerDeactivate}
                      disabled={
                        deleting ||
                        dangerConfirm.trim().toUpperCase() !== 'SUPPRIMER'
                      }
                    >
                      {deleting ? 'Suppression...' : 'Supprimer'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
