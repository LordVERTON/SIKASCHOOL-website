'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function PaymentCancelPage() {
  const pathname = usePathname();
  const spaceBase = pathname?.startsWith('/family') ? '/family' : '/student';
  return (
    <main className="flex min-h-[calc(100vh-5rem)] items-center justify-center px-4 py-16">
      <div className="border-stroke dark:border-strokedark dark:bg-blacksection w-full max-w-lg rounded-2xl border bg-white p-8 text-center">
        <h1 className="text-2xl font-bold text-black md:text-3xl dark:text-white">
          Achat interrompu
        </h1>
        <p className="text-waterloo dark:text-manatee mt-4 leading-relaxed">
          Vous avez quitté le paiement. Vérifiez son statut dans votre espace
          avant de reprendre votre achat.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link href={`${spaceBase}/paiements`} className="sika-button">
            Retour aux paiements
          </Link>
          <Link href={spaceBase} className="sika-button sika-button-secondary">
            Tableau de bord
          </Link>
        </div>
      </div>
    </main>
  );
}
