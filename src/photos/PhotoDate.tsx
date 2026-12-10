const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function PhotoDate({ createdAt }: { createdAt: string }) {
  const date = new Date(createdAt);
  let label = createdAt;
  try {
    label = dateFormatter.format(date);
  } catch {
    // Preserve the stored value if an older or malformed date cannot be formatted.
  }
  return <time dateTime={createdAt}>{label}</time>;
}
