'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function PaymentSuccessPage() {
  const pathname = usePathname();
  const spaceBase = pathname?.startsWith('/family') ? '/family' : '/student';
  return (
    <main className="flex min-h-[calc(100vh-5rem)] items-center justify-center px-4 py-16">
      <div className="border-stroke dark:border-strokedark dark:bg-blacksection w-full max-w-lg rounded-2xl border bg-white p-8 text-center">
        <h1 className="text-2xl font-bold text-black md:text-3xl dark:text-white">
          Retour du paiement
        </h1>
        <p className="text-waterloo dark:text-manatee mt-4 leading-relaxed">
          Retrouvez le statut de votre achat, vos crédits et vos factures dans
          votre espace paiements. Votre solde peut prendre quelques instants à
          se mettre à jour.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link href={`${spaceBase}/paiements`} className="sika-button">
            Vérifier mon paiement
          </Link>
          <Link
            href={`${spaceBase}/tutors`}
            className="sika-button sika-button-secondary"
          >
            Mes tuteurs
          </Link>
        </div>
      </div>
    </main>
  );
}
