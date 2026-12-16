import { PRODUCT_NAME } from "@/lib/constants";

/**
 * Banner Recall mark: a hanging banner with a recall notch cut into its
 * foot, carrying three transcript bars. The notch is the memory cue —
 * the moment flagged to come back to.
 */
export function BrandMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      role="img"
      aria-label={PRODUCT_NAME}
      className={className}
    >
      <rect width="40" height="40" rx="9" fill="#211d33" />
      <path
        d="M12 8h16v19.2l-8-5.4-8 5.4V8Z"
        fill="#e8590c"
      />
      <rect x="16" y="13" width="8" height="2.4" rx="1.2" fill="#fff7ed" />
      <rect x="16" y="17.4" width="5.4" height="2.4" rx="1.2" fill="#fff7ed" opacity="0.75" />
    </svg>
  );
}

export function BrandLockup({
  markClassName = "h-8 w-8",
  textClassName = "text-base",
}: {
  markClassName?: string;
  textClassName?: string;
}) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandMark className={markClassName} />
      <span
        className={`font-display font-semibold tracking-tight text-foreground ${textClassName}`}
      >
        {PRODUCT_NAME}
      </span>
    </span>
  );
}
