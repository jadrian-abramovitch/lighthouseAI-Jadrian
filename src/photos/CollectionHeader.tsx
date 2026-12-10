import type { Ref } from "react";
import { PROGRAMMATIC_TAB_INDEX } from "../uiMetrics.js";

interface Props {
  headingRef: Ref<HTMLHeadingElement>;
  savedCount?: number;
  showReorder: boolean;
  reorderDisabled: boolean;
  reorderButtonRef: Ref<HTMLButtonElement>;
  onReorder: () => void;
}

export function CollectionHeader({
  headingRef,
  savedCount,
  showReorder,
  reorderDisabled,
  reorderButtonRef,
  onReorder,
}: Props) {
  return (
    <div className="collection-head">
      <h2
        id="collection-title"
        ref={headingRef}
        tabIndex={PROGRAMMATIC_TAB_INDEX}
      >
        Collection
      </h2>
      <div className="collection-actions">
        {savedCount !== undefined && <span>{savedCount} saved</span>}
        {showReorder && (
          <button
            ref={reorderButtonRef}
            type="button"
            className="browse"
            disabled={reorderDisabled}
            onClick={onReorder}
          >
            Reorder
          </button>
        )}
      </div>
    </div>
  );
}
