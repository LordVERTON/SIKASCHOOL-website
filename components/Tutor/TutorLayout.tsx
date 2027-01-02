'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import LogoutButton from '../Auth/LogoutButton';
import CreateTutorSessionModal from './CreateTutorSessionModal';
import { hasAdminPermissions } from '@/lib/admin-permissions';
import { useUnreadAdminNotifications } from '@/hooks/useUnreadAdminNotifications';
import MobileFooterNav from '../Common/MobileFooterNav';
import SessionNotificationsPopup from '../Common/SessionNotificationsPopup';
import SkipLink from '../Accessibility/SkipLink';

interface TutorLayoutProps {
  children: React.ReactNode;
}

export default function TutorLayout({ children }: TutorLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [hideLogo, setHideLogo] = useState(false);
  const [lastScrollY, setLastScrollY] = useState(0);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [showCreateSession, setShowCreateSession] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const [assignedStudents, setAssignedStudents] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const { unreadCount } = useUnreadAdminNotifications();

  useEffect(() => {
    // Récupérer les informations de l'utilisateur connecté
    const fetchUserInfo = async () => {
      try {
        const response = await fetch('/api/auth/me');
        if (response.ok) {
          const userData = await response.json();
          setUserEmail(userData.email);
          setUserRole(userData.role);
        }
      } catch (error) {
        console.error(
          'Erreur lors de la récupération des informations utilisateur:',
          error
        );
      }
    };

    fetchUserInfo();
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const current = window.scrollY || 0;
      const isDown = current > lastScrollY;
      if (current > 80 && isDown) {
        setHideLogo(true);
      } else {
        setHideLogo(false);
      }
      setLastScrollY(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [lastScrollY]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const drawer = sidebarRef.current;
    const trigger = menuButtonRef.current;
    if (!drawer) return;
    const focusables = () =>
      Array.from(
        drawer.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter(element => element.getClientRects().length > 0);
    focusables()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSidebarOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !drawer.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (trigger?.isConnected) trigger.focus();
    };
  }, [sidebarOpen]);

  useEffect(() => {
    if (!showCreateSession || assignedStudents.length > 0) return;

    const loadStudents = async () => {
      const res = await fetch('/api/tutor/students', {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        setAssignedStudents(
          (data.students || []).map((s: any) => ({ id: s.id, name: s.name }))
        );
      }
    };

    void loadStudents();
  }, [assignedStudents.length, showCreateSession]);

  // Vérifier si l'utilisateur a les permissions admin
  const isAdmin =
    userEmail && userRole
      ? hasAdminPermissions({ email: userEmail, role: userRole })
      : false;

  return (
    <div className="min-h-screen bg-[#f7f8fb] dark:bg-black">
      <SkipLink />
      {/* Logo SikaSchool en haut à droite (auto-hide on scroll) */}
      <div
        className={`fixed top-4 right-4 z-50 hidden transition-transform duration-300 lg:block ${hideLogo ? '-translate-y-20' : 'translate-y-0'}`}
      >
        <Image
          src="/images/logo/logo-light.svg"
          alt="SikaSchool Logo"
          width={120}
          height={40}
          className="h-10 w-auto dark:hidden"
        />
        <Image
          src="/images/logo/logo-light.svg"
          alt="SikaSchool Logo"
          width={120}
          height={40}
          className="hidden h-10 w-auto dark:block dark:brightness-0 dark:invert"
        />
      </div>

      {/* Mobile sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="bg-opacity-75 fixed inset-0 bg-gray-600"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <div
            ref={sidebarRef}
            id="tutor-mobile-sidebar"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tutor-mobile-sidebar-title"
            className="dark:bg-blacksection relative flex w-64 flex-col bg-white"
          >
            <div className="flex h-16 items-center justify-between px-4">
              <h1
                id="tutor-mobile-sidebar-title"
                className="text-xl font-bold text-black dark:text-white"
              >
                {userRole === 'ADMIN'
                  ? 'Espace Administration'
                  : 'Espace Tuteur'}
              </h1>
              <button
                type="button"
                aria-label="Fermer le menu"
                aria-expanded={sidebarOpen}
                aria-controls="tutor-mobile-sidebar"
                onClick={() => setSidebarOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-2 py-4">
              <Link
                href="/tutor"
                className="group text-waterloo dark:text-manatee flex items-center rounded-md px-2 py-2 text-sm font-medium hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                onClick={() => setSidebarOpen(false)}
              >
                <svg
                  className="text-waterloo dark:text-manatee mr-3 h-5 w-5 group-hover:text-black dark:group-hover:text-white"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path d="M3 4a1 1 0 011-1h12a1 1 0 011 1v2a1 1 0 01-1 1H4a1 1 0 01-1-1V4zM3 10a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H4a1 1 0 01-1-1v-6zM14 9a1 1 0 00-1 1v6a1 1 0 001 1h2a1 1 0 001-1v-6a1 1 0 00-1-1h-2z" />
                </svg>
                Tableau de bord
              </Link>
              <Link
                href="/tutor/messages"
                className="group text-waterloo dark:text-manatee flex items-center rounded-md px-2 py-2 text-sm font-medium hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                onClick={() => setSidebarOpen(false)}
              >
                <svg
                  className="text-waterloo dark:text-manatee mr-3 h-5 w-5 group-hover:text-black dark:group-hover:text-white"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path d="M18 13a1 1 0 01-1 1H7l-4 4V4a1 1 0 011-1h13a1 1 0 011 1v9z" />
                </svg>
                Messages
              </Link>
              <Link
                href="/tutor/eleves"
                className="group text-waterloo dark:text-manatee flex items-center rounded-md px-2 py-2 text-sm font-medium hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                onClick={() => setSidebarOpen(false)}
              >
                <svg
                  className="text-waterloo dark:text-manatee mr-3 h-5 w-5 group-hover:text-black dark:group-hover:text-white"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z" />
                </svg>
                Mes élèves
              </Link>
              <Link
                href="/tutor/calendar"
                className="group text-waterloo dark:text-manatee flex items-center rounded-md px-2 py-2 text-sm font-medium hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                onClick={() => setSidebarOpen(false)}
              >
                <svg
                  className="text-waterloo dark:text-manatee mr-3 h-5 w-5 group-hover:text-black dark:group-hover:text-white"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z"
                    clipRule="evenodd"
                  />
                </svg>
                Calendrier
              </Link>
              <Link
                href="/tutor/notifications"
                className="group text-waterloo dark:text-manatee flex items-center rounded-md px-2 py-2 text-sm font-medium hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                onClick={() => setSidebarOpen(false)}
              >
                <span className="relative mr-3 h-5 w-5">
                  <svg
                    className="text-waterloo dark:text-manatee h-5 w-5 group-hover:text-black dark:group-hover:text-white"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zm0 16a3 3 0 01-3-3h6a3 3 0 01-3 3z" />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </span>
                Notifications
              </Link>
              <Link
                href="/tutor/history"
                className="group text-waterloo dark:text-manatee flex items-center rounded-md px-2 py-2 text-sm font-medium hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                onClick={() => setSidebarOpen(false)}
              >
                <svg
                  className="text-waterloo dark:text-manatee mr-3 h-5 w-5 group-hover:text-black dark:group-hover:text-white"
                  width="20"
                  height="20"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
                    clipRule="evenodd"
                  />
                </svg>
                Historique
              </Link>
              <Link
                href="/tutor/disponibilites"
                className="group text-waterloo dark:text-manatee flex items-center rounded-md px-2 py-2 text-sm font-medium hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                onClick={() => setSidebarOpen(false)}
              >
                <svg
                  className="text-waterloo dark:text-manatee mr-3 h-5 w-5 group-hover:text-black dark:group-hover:text-white"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z"
                    clipRule="evenodd"
                  />
                </svg>
                Disponibilités
              </Link>
              <Link
                href="/tutor/paiements"
                className="group text-waterloo dark:text-manatee flex items-center rounded-md px-2 py-2 text-sm font-medium hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                onClick={() => setSidebarOpen(false)}
              >
                <svg
                  className="text-waterloo dark:text-manatee mr-3 h-5 w-5 group-hover:text-black dark:group-hover:text-white"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a2 2 0 100-4 2 2 0 000 4z" />
                </svg>
                Paiements
              </Link>
              <Link
                href="/tutor/profile"
                className="group text-waterloo dark:text-manatee flex items-center rounded-md px-2 py-2 text-sm font-medium hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                onClick={() => setSidebarOpen(false)}
              >
                <svg
                  className="text-waterloo dark:text-manatee mr-3 h-5 w-5 group-hover:text-black dark:group-hover:text-white"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path d="M10 2a5 5 0 100 10 5 5 0 000-10zM3 18a7 7 0 1114 0H3z" />
                </svg>
                Profil
              </Link>
              {isAdmin && (
                <Link
                  href="/tutor/administration"
                  className="group flex items-center rounded-md px-2 py-2 text-sm font-medium text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-900/20 dark:hover:text-red-300"
                  onClick={() => setSidebarOpen(false)}
                >
                  <svg
                    className="mr-3 h-5 w-5 text-red-600 group-hover:text-red-700 dark:text-red-400 dark:group-hover:text-red-300"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z"
                      clipRule="evenodd"
                    />
                  </svg>
                  Administration
                </Link>
              )}
            </nav>

            {/* Bouton de déconnexion mobile */}
            <div className="border-t border-gray-200 px-2 py-4 dark:border-gray-700">
              <LogoutButton />
            </div>
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:z-50 lg:flex lg:w-64 lg:flex-col">
        <div className="dark:bg-blacksection flex grow flex-col gap-y-5 overflow-y-auto bg-white px-6 pb-4">
          <div className="flex h-16 shrink-0 items-center">
            <h1 className="text-xl font-bold text-black dark:text-white">
              {userRole === 'ADMIN' ? 'Espace Administration' : 'Espace Tuteur'}
            </h1>
          </div>
          <nav className="flex flex-1 flex-col">
            <ul role="list" className="flex flex-1 flex-col gap-y-7">
              <li>
                <ul role="list" className="-mx-2 space-y-1">
                  <li>
                    <Link
                      href="/tutor"
                      className="group text-waterloo dark:text-manatee flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                    >
                      <svg
                        className="text-waterloo dark:text-manatee h-6 w-6 shrink-0 group-hover:text-black dark:group-hover:text-white"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M3 4a1 1 0 011-1h12a1 1 0 011 1v2a1 1 0 01-1 1H4a1 1 0 01-1-1V4zM3 10a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H4a1 1 0 01-1-1v-6zM14 9a1 1 0 00-1 1v6a1 1 0 001 1h2a1 1 0 001-1v-6a1 1 0 00-1-1h-2z" />
                      </svg>
                      Tableau de bord
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/tutor/messages"
                      className="group text-waterloo dark:text-manatee flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                    >
                      <svg
                        className="text-waterloo dark:text-manatee h-6 w-6 shrink-0 group-hover:text-black dark:group-hover:text-white"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M18 13a1 1 0 01-1 1H7l-4 4V4a1 1 0 011-1h13a1 1 0 011 1v9z" />
                      </svg>
                      Messages
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/tutor/eleves"
                      className="group text-waterloo dark:text-manatee flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                    >
                      <svg
                        className="text-waterloo dark:text-manatee h-6 w-6 shrink-0 group-hover:text-black dark:group-hover:text-white"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z" />
                      </svg>
                      Mes élèves
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/tutor/calendar"
                      className="group text-waterloo dark:text-manatee flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                    >
                      <svg
                        className="text-waterloo dark:text-manatee h-6 w-6 shrink-0 group-hover:text-black dark:group-hover:text-white"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z"
                          clipRule="evenodd"
                        />
                      </svg>
                      Calendrier
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/tutor/history"
                      className="group text-waterloo dark:text-manatee flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                    >
                      <svg
                        className="text-waterloo dark:text-manatee h-6 w-6 shrink-0 group-hover:text-black dark:group-hover:text-white"
                        width="20"
                        height="20"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                      >
                        <path
                          fillRule="evenodd"
                          d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
                          clipRule="evenodd"
                        />
                      </svg>
                      Historique
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/tutor/notifications"
                      className="group text-waterloo dark:text-manatee flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                    >
                      <span className="relative h-6 w-6 shrink-0">
                        <svg
                          className="text-waterloo dark:text-manatee h-6 w-6 group-hover:text-black dark:group-hover:text-white"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zm0 16a3 3 0 01-3-3h6a3 3 0 01-3 3z" />
                        </svg>
                        {unreadCount > 0 && (
                          <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                            {unreadCount > 9 ? '9+' : unreadCount}
                          </span>
                        )}
                      </span>
                      Notifications
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/tutor/disponibilites"
                      className="group text-waterloo dark:text-manatee flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                    >
                      <svg
                        className="text-waterloo dark:text-manatee h-6 w-6 shrink-0 group-hover:text-black dark:group-hover:text-white"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z"
                          clipRule="evenodd"
                        />
                      </svg>
                      Disponibilités
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/tutor/paiements"
                      className="group text-waterloo dark:text-manatee flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                    >
                      <svg
                        className="text-waterloo dark:text-manatee h-6 w-6 shrink-0 group-hover:text-black dark:group-hover:text-white"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a2 2 0 100-4 2 2 0 000 4z" />
                      </svg>
                      Paiements
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/tutor/profile"
                      className="group text-waterloo dark:text-manatee flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white"
                    >
                      <svg
                        className="text-waterloo dark:text-manatee h-6 w-6 shrink-0 group-hover:text-black dark:group-hover:text-white"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M10 2a5 5 0 100 10 5 5 0 000-10zM3 18a7 7 0 1114 0H3z" />
                      </svg>
                      Profil
                    </Link>
                  </li>
                  {isAdmin && (
                    <li>
                      <Link
                        href="/tutor/administration"
                        className="group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-900/20 dark:hover:text-red-300"
                      >
                        <svg
                          className="h-6 w-6 shrink-0 text-red-600 group-hover:text-red-700 dark:text-red-400 dark:group-hover:text-red-300"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z"
                            clipRule="evenodd"
                          />
                        </svg>
                        Administration
                      </Link>
                    </li>
                  )}
                </ul>
              </li>
            </ul>
          </nav>

          {/* Bouton de déconnexion desktop */}
          <div className="border-t border-gray-200 px-2 py-4 dark:border-gray-700">
            <LogoutButton />
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="lg:pl-64">
        <header className="border-stroke dark:border-strokedark sticky top-0 z-30 border-b bg-white/95 px-4 py-3 backdrop-blur lg:hidden dark:bg-black/85">
          <div className="relative flex items-center justify-center">
            <button
              ref={menuButtonRef}
              type="button"
              aria-label="Ouvrir le menu"
              aria-expanded={sidebarOpen}
              aria-controls="tutor-mobile-sidebar"
              className="absolute left-0 rounded-md bg-white p-2 text-gray-700 shadow-md dark:bg-gray-800 dark:text-gray-300"
              onClick={() => setSidebarOpen(true)}
            >
              <span className="sr-only">Ouvrir le menu</span>
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="1.5"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                />
              </svg>
            </button>
            <Link href="/tutor" className="flex items-center gap-2">
              <Image
                src="/images/logo/logo-light.svg"
                alt="SikaSchool"
                width={118}
                height={34}
                className="h-8 w-auto dark:hidden"
                priority
              />
              <Image
                src="/images/logo/logo-light.svg"
                alt="SikaSchool"
                width={118}
                height={34}
                className="hidden h-8 w-auto dark:block dark:brightness-0 dark:invert"
                priority
              />
            </Link>
          </div>
        </header>

        {/* Page content */}
        <main id="main-content" tabIndex={-1} className="pt-4 pb-24 lg:py-6">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            {children}
          </div>
        </main>
      </div>
      <SessionNotificationsPopup
        apiEndpoint="/api/tutor/notifications"
        viewAllHref="/tutor/notifications"
      />

      {/* Mobile footer navigation */}
      <MobileFooterNav
        items={[
          {
            href: '/tutor',
            label: 'Accueil',
            icon: (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M3 11.5 12 4l9 7.5" />
                <path d="M5 10.5V20h14v-9.5" />
                <path d="M9 20v-6h6v6" />
              </svg>
            ),
          },
          {
            href: '/tutor/calendar',
            label: 'Calendrier',
            icon: (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Z" />
              </svg>
            ),
          },
          {
            href: '/tutor/calendar',
            label: 'Créer',
            primary: true,
            onClick: () => setShowCreateSession(true),
            icon: (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
            ),
          },
          {
            href: '/tutor/notifications',
            label: 'Alertes',
            badge: unreadCount,
            icon: (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M18 16v-5a6 6 0 1 0-12 0v5l-2 2h16l-2-2Z" />
                <path d="M10 20a2 2 0 0 0 4 0" />
              </svg>
            ),
          },
        ]}
        menuItems={[
          {
            href: '/tutor/messages',
            label: 'Messages',
            icon: (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M4 5h16v12H7l-3 3V5Z" />
                <path d="M8 9h8M8 13h5" />
              </svg>
            ),
          },
          {
            href: '/tutor/eleves',
            label: 'Élèves',
            icon: (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M16 11a4 4 0 1 0-8 0" />
                <path d="M4 21a8 8 0 0 1 16 0" />
                <path d="M19 8v4M21 10h-4" />
              </svg>
            ),
          },
          {
            href: '/tutor/history',
            label: 'Historique',
            icon: (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M12 8v5l3 2" />
                <path d="M4 12a8 8 0 1 0 2.35-5.65" />
                <path d="M4 4v5h5" />
              </svg>
            ),
          },
          {
            href: '/tutor/disponibilites',
            label: 'Dispos',
            icon: (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Z" />
                <path d="M9 14l2 2 4-5" />
              </svg>
            ),
          },
          {
            href: '/tutor/paiements',
            label: 'Paiements',
            icon: (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M3 7h18v10H3z" />
                <path d="M3 10h18" />
                <path d="M7 15h4" />
              </svg>
            ),
          },
          {
            href: '/tutor/statistics',
            label: 'Stats',
            icon: (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M4 19V5" />
                <path d="M8 17v-6M13 17V7M18 17v-3" />
                <path d="M4 19h17" />
              </svg>
            ),
          },
          {
            href: '/tutor/profile',
            label: 'Profil',
            icon: (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
                <path d="M4 21a8 8 0 0 1 16 0" />
              </svg>
            ),
          },
          ...(isAdmin
            ? [
                {
                  href: '/tutor/administration',
                  label: 'Admin',
                  icon: (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M12 3l7 4v5c0 4-3 7-7 9-4-2-7-5-7-9V7l7-4Z" />
                      <path d="M9 12l2 2 4-4" />
                    </svg>
                  ),
                },
              ]
            : []),
        ]}
      />

      {showCreateSession && (
        <CreateTutorSessionModal
          students={assignedStudents}
          onClose={() => setShowCreateSession(false)}
          onSuccess={() => setShowCreateSession(false)}
        />
      )}
    </div>
  );
}
