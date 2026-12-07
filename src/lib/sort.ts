import {isNullish} from '$lib/type';

export type TSortDirection = 'asc' | 'desc';

export const toggleSortDirection = (direction: TSortDirection): TSortDirection =>
  direction === 'asc' ? 'desc' : 'asc';

export const compareForSort = (
  a: number | string | null | undefined,
  b: number | string | null | undefined,
  direction: TSortDirection,
): number => {
  if (isNullish(a) && isNullish(b)) return 0;
  if (isNullish(a)) return 1;
  if (isNullish(b)) return -1;

  if (typeof a === 'string' || typeof b === 'string') {
    const result = String(a).localeCompare(String(b));

    return direction === 'asc' ? result : -result;
  }

  const result = a - b;

  return direction === 'asc' ? result : -result;
};
