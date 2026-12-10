import { useEffect, useState } from "react";

export function FilePreview({
  file,
  className,
}: {
  file: File;
  className?: string;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url ? (
    <img className={className} src={url} alt={`Preview of ${file.name}`} />
  ) : null;
}
