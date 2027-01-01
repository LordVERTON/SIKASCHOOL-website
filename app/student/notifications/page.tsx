'use client';
import { usePathname } from 'next/navigation';
import NotificationCentre from '@/components/Common/NotificationCentre';
export default function StudentNotificationsPage() {
  const pathname = usePathname();
  return (
    <NotificationCentre
      viewer="student"
      basePath={pathname?.startsWith('/family') ? '/family' : '/student'}
    />
  );
}
