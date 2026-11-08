import { useState } from 'react';
import { useResource } from './useResource';
export function usePage<T>(path: string | null, size = 20) {
  const [position, setPosition] = useState({ path, offset: 0 });
  const offset = position.path === path ? position.offset : 0;
  if (position.path !== path) setPosition({ path, offset: 0 });
  const resource = useResource<T[]>(
    path ? `${path}${path.includes('?') ? '&' : '?'}limit=${size}&offset=${offset}` : null,
  );
  return {
    ...resource,
    offset,
    previous: () => setPosition({ path, offset: Math.max(0, offset - size) }),
    next: () => setPosition({ path, offset: Math.min(10000, offset + size) }),
    hasPrevious: offset > 0,
    hasNext: resource.data?.length === size && offset < 10000,
  };
}
