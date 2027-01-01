export const isPublicPreview =
  process.env.NEXT_PUBLIC_PREVIEW_PUBLIC_ONLY === 'true';

/** Fail closed without constructing a client or retaining any database URL/key. */
export function unavailablePreviewClient<T>(): T {
  return new Proxy(
    {},
    {
      get() {
        throw new Error(
          'Les espaces connectés sont indisponibles sur cet aperçu public.'
        );
      },
    }
  ) as T;
}
