import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-900">
      <div className="w-full max-w-md rounded-lg bg-white p-8 text-center shadow-lg dark:bg-gray-800">
        <div className="mb-6">
          <h1 className="text-primary mb-4 text-6xl font-bold">404</h1>
          <h2 className="mb-2 text-2xl font-semibold text-gray-900 dark:text-white">
            Page non trouvée
          </h2>
          <p className="mb-6 text-gray-600 dark:text-gray-400">
            Désolé, la page que vous recherchez n'existe pas.
          </p>
        </div>

        <div className="space-y-4">
          <Link
            href="/"
            className="bg-primary hover:bg-primary/90 inline-block w-full rounded-lg px-6 py-3 text-white transition-colors"
          >
            Retour à l'accueil
          </Link>

          <Link
            href="/student"
            className="inline-block w-full rounded-lg bg-gray-100 px-6 py-3 text-gray-900 transition-colors hover:bg-gray-200 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600"
          >
            Tableau de bord étudiant
          </Link>
        </div>
      </div>
    </div>
  );
}
