export function movePhotoInOrder(ids: readonly number[], from: number, to: number): number[] | undefined {
  const source = ids.indexOf(from);
  const destination = ids.indexOf(to);
  if (source < 0 || destination < 0 || source === destination) return undefined;

  const next = [...ids];
  next.splice(source, 1);
  next.splice(destination, 0, from);
  return next;
}
