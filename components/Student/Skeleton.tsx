interface SkeletonProps {
  className?: string;
  lines?: number;
}

export function Skeleton({ className = '', lines = 1 }: SkeletonProps) {
  if (lines === 1) {
    return (
      <div
        className={`animate-pulse rounded bg-gray-200 dark:bg-gray-700 ${className}`}
      ></div>
    );
  }

  return (
    <div className="space-y-2">
      {Array.from({ length: lines }).map((_, index) => (
        <div
          key={index}
          className={`animate-pulse rounded bg-gray-200 dark:bg-gray-700 ${
            index === lines - 1 ? 'w-3/4' : 'w-full'
          } ${className}`}
        ></div>
      ))}
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="animate_top border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection rounded-lg border bg-white p-7.5">
      <Skeleton className="mb-6 h-48 w-full" />
      <Skeleton className="mb-2 h-6 w-3/4" />
      <Skeleton className="mb-2 h-4 w-full" />
      <Skeleton className="mb-4 h-4 w-1/2" />
      <Skeleton className="mb-2 h-2 w-full" />
      <Skeleton className="mb-4 h-4 w-1/3" />
      <div className="flex gap-2">
        <Skeleton className="h-10 flex-1" />
        <Skeleton className="h-10 flex-1" />
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection overflow-x-auto rounded-lg border bg-white">
      <table className="text-para2 w-full text-left">
        <thead>
          <tr className="border-stroke dark:border-strokedark border-b">
            {Array.from({ length: 6 }).map((_, index) => (
              <th key={index} className="px-6 py-3">
                <Skeleton className="h-4 w-20" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, rowIndex) => (
            <tr
              key={rowIndex}
              className="border-stroke dark:border-strokedark border-b last:border-0"
            >
              {Array.from({ length: 6 }).map((_, colIndex) => (
                <td key={colIndex} className="px-6 py-3">
                  <Skeleton className="h-4 w-24" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StatsSkeleton() {
  return (
    <div className="grid gap-7.5 md:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={index}
          className="animate_top border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection rounded-lg border bg-white p-7.5"
        >
          <Skeleton className="mb-2 h-4 w-24" />
          <Skeleton className="mb-2 h-8 w-16" />
          <Skeleton className="h-3 w-12" />
        </div>
      ))}
    </div>
  );
}
