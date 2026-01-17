'use client';

import { useEffect } from 'react';

export default function ErudaProvider() {
  useEffect(() => {
    if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/eruda';
      script.async = true;
      script.onload = () => {
        // @ts-ignore
        window.eruda?.init();
      };
      document.body.appendChild(script);
    }
  }, []);

  return null;
}
