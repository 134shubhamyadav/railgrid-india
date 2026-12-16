import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false
    }
  }
});

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string | { message?: string } };
      if (typeof data.error === 'string') message = data.error;
      else if (data.error?.message) message = data.error.message;
    } catch {
      const text = await res.text().catch(() => '');
      if (text) message = text.slice(0, 140);
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}
