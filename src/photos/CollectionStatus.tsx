import { RotateCcw } from "lucide-react";
import { ICON_SIZE_LABEL } from "../uiMetrics.js";

interface Props {
  showOrderHint: boolean;
  savingOrder: boolean;
  reorderError?: Error;
  showBatchRetry: boolean;
  retryableCount: number;
  loadError: boolean;
  loading: boolean;
  onRetry: () => void;
  onReload: () => void;
}

export function CollectionStatus({
  showOrderHint,
  savingOrder,
  reorderError,
  showBatchRetry,
  retryableCount,
  loadError,
  loading,
  onRetry,
  onReload,
}: Props) {
  return (
    <>
      {showOrderHint && (
        <p className="collection-order-hint">
          {savingOrder ? (
            <span role="status">Saving order…</span>
          ) : (
            "Drag photos, or use Reorder to change their order."
          )}
        </p>
      )}

      {reorderError && (
        <p className="error" role="alert">
          {reorderError.message}
        </p>
      )}

      {showBatchRetry && (
        <button className="browse row-retry" onClick={onRetry}>
          <RotateCcw size={ICON_SIZE_LABEL} />
          Retry {retryableCount} uploads
        </button>
      )}

      {loadError && (
        <div className="empty" role="alert">
          Couldn’t load your collection.
          <button className="browse" onClick={onReload}>
            <RotateCcw size={ICON_SIZE_LABEL} />
            Try again
          </button>
        </div>
      )}

      {loading && <p role="status">Loading collection…</p>}
    </>
  );
}
