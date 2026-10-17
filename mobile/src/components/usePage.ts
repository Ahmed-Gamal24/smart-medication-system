import { useState } from 'react';
import { useResource } from './useResource';
export function usePage<T>(path: string | null, size = 20) {
  const [offset, setOffset] = useState(0);
  const resource = useResource<T[]>(
    path ? `${path}${path.includes('?') ? '&' : '?'}limit=${size}&offset=${offset}` : null,
  );
  return {
    ...resource,
    offset,
    previous: () => setOffset(Math.max(0, offset - size)),
    next: () => setOffset(Math.min(10000, offset + size)),
    hasPrevious: offset > 0,
    hasNext: resource.data?.length === size && offset < 10000,
  };
}
