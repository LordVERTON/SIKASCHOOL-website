'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import LogoutButton from '../Auth/LogoutButton';
import { useUnreadNotifications } from '@/hooks/useUnreadNotifications';

const navigation = [
  {
    name: 'Tableau de bord',
    href: '/student',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <path d="M3 4a1 1 0 011-1h12a1 1 0 011 1v2a1 1 0 01-1 1H4a1 1 0 01-1-1V4zM3 10a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H4a1 1 0 01-1-1v-6zM14 9a1 1 0 00-1 1v6a1 1 0 001 1h2a1 1 0 001-1v-6a1 1 0 00-1-1h-2z" />
      </svg>
    ),
  },
  {
    name: 'Mes tuteurs',
    href: '/student/tutors',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z" />
      </svg>
    ),
  },
  {
    name: 'Historique',
    href: '/student/history',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
          clipRule="evenodd"
        />
      </svg>
    ),
  },
  {
    name: 'Messages',
    href: '/student/messages',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" />
        <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" />
      </svg>
    ),
  },
  {
    name: 'Calendrier',
    href: '/student/calendar',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z"
          clipRule="evenodd"
        />
      </svg>
    ),
  },
  {
    name: 'Notifications',
    href: '/student/notifications',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM10 18a3 3 0 01-3-3h6a3 3 0 01-3 3z" />
      </svg>
    ),
  },
  {
    name: 'Paiements',
    href: '/student/paiements',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M4 4a2 2 0 00-2 2v1h16V6a2 2 0 00-2-2H4zM18 9H2v5a2 2 0 002 2h12a2 2 0 002-2V9zM4 13a1 1 0 011-1h1a1 1 0 110 2H5a1 1 0 01-1-1zm5-1a1 1 0 100 2h1a1 1 0 100-2H9z"
          clipRule="evenodd"
        />
      </svg>
    ),
  },
  {
    name: 'Mon profil',
    href: '/student/profile',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
          clipRule="evenodd"
        />
      </svg>
    ),
  },
];

export default function StudentSidebar({
  basePath = '/student',
  title = 'Espace Étudiant',
  showPayments = false,
}: {
  basePath?: '/student' | '/family';
  title?: string;
  showPayments?: boolean;
}) {
  const pathname = usePathname();
  const { unreadCount } = useUnreadNotifications();
  const visibleNavigation = navigation.filter(
    item => showPayments || item.href !== '/student/paiements'
  );

  return (
    <div className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col">
      <div className="dark:bg-blacksection border-stroke dark:border-strokedark flex flex-grow flex-col overflow-y-auto border-r bg-white pt-5 pb-4">
        <div className="flex flex-shrink-0 items-center px-4">
          <h1 className="text-xl font-bold text-black dark:text-white">
            {title}
          </h1>
        </div>
        <div className="mt-5 flex flex-grow flex-col">
          <nav className="flex-1 space-y-1 px-2">
            {visibleNavigation.map(item => {
              const href = item.href.replace('/student', basePath);
              const isActive = pathname === href;
              const showBadge =
                item.href === '/student/notifications' && unreadCount > 0;
              return (
                <Link
                  key={item.name}
                  href={href}
                  className={`group flex items-center rounded-md px-2 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary text-white'
                      : 'text-waterloo dark:text-manatee hover:bg-gray-50 hover:text-black dark:hover:bg-gray-800 dark:hover:text-white'
                  }`}
                >
                  <span className="relative mr-3 h-5 w-5 flex-shrink-0">
                    <span
                      className={`h-5 w-5 ${
                        isActive
                          ? 'text-white'
                          : 'text-waterloo dark:text-manatee group-hover:text-black dark:group-hover:text-white'
                      }`}
                    >
                      {item.icon}
                    </span>
                    {showBadge && (
                      <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </span>
                  {item.name}
                </Link>
              );
            })}
          </nav>

          {/* Bouton de déconnexion desktop */}
          <div className="border-t border-gray-200 px-2 py-4 dark:border-gray-700">
            <LogoutButton />
          </div>
        </div>
      </div>
    </div>
  );
}
