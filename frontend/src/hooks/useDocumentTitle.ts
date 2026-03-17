import { useEffect } from 'react';

const APP_TITLE = import.meta.env.VITE_APP_TITLE ?? 'App';

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title ? `${title} | ${APP_TITLE}` : APP_TITLE;
    return () => {
      document.title = APP_TITLE;
    };
  }, [title]);
}
