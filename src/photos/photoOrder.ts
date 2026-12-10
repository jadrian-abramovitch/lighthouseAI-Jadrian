const FIRST_ARRAY_INDEX = 0;
const ARRAY_ITEM_COUNT = 1;
const INVALID_ARRAY_INDEX = -1;

export function movePhotoInOrder(
  ids: readonly number[],
  from: number,
  to: number,
): number[] | undefined {
  const source = ids.indexOf(from);
  const destination = ids.indexOf(to);
  if (
    source === INVALID_ARRAY_INDEX ||
    destination === INVALID_ARRAY_INDEX ||
    source === destination
  )
    return undefined;

  const next = [...ids];
  next.splice(source, ARRAY_ITEM_COUNT);
  next.splice(destination, FIRST_ARRAY_INDEX, from);
  return next;
}
