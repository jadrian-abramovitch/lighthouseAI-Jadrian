const dateFormatter = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });

export function PhotoDate({ createdAt }: { createdAt: string }) {
  return <time dateTime={createdAt}>{dateFormatter.format(new Date(createdAt))}</time>;
}
