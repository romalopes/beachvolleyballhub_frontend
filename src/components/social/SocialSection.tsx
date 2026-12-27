import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SocialSkeleton } from "./SocialSkeleton";

interface SocialSectionProps {
  /** Section title */
  title: string;
  /** Total count for subtitle */
  total?: number;
  /** Children to render (the list) */
  children?: React.ReactNode;
  /** Loading state */
  loading?: boolean;
  /** Error state */
  error?: string | null;
  /**
   * Called when the reader asks to retry a failed load. When provided, the
   * error state offers a "Try again" button instead of only pointing at the
   * full list — a transient API failure should not need a page reload.
   */
  onRetry?: () => void;
  /** Empty state message */
  emptyMessage?: string;
  /** Empty state action */
  emptyAction?: React.ReactNode;
  /** "See all" link destination */
  seeAllHref?: string;
  /** "See all" link label */
  seeAllLabel?: string;
  /** Custom className for the section */
  className?: string;
  /** Custom className for the header */
  headerClassName?: string;
  /** Custom className for the content */
  contentClassName?: string;
  /** Maximum items to show in preview (for homepage) */
  maxItems?: number;
  /** Items array for preview rendering */
  items?: React.ReactNode[];
  /** Skeleton rows count */
  skeletonRows?: number;
}

/**
 * Reusable social section wrapper with header, loading, error, empty states,
 * and optional "See all" link. Used for Friends, Suggestions, Followers, etc.
 */
export function SocialSection({
  title,
  total,
  children,
  loading = false,
  error = null,
  onRetry,
  emptyMessage = "No results",
  emptyAction = null,
  seeAllHref,
  seeAllLabel = "See all",
  className = "",
  headerClassName = "",
  contentClassName = "",
  maxItems,
  items,
  skeletonRows = 4,
}: SocialSectionProps) {
  // Show skeleton while loading
  if (loading && !error && (!items || items.length === 0)) {
    return <SocialSkeleton heading={title} rows={skeletonRows} />;
  }

  // Show error state
  if (error) {
    return (
      <section
        className={`social-section social-section--error ${className}`}
        aria-live="polite"
      >
        <header className={`social-section__header ${headerClassName}`}>
          <h2>{title}</h2>
          {total !== undefined && (
            <p className="social-section__count">
              {total} {total === 1 ? "result" : "results"}
            </p>
          )}
        </header>
        <div className="social-section__error">
          <p className="auth-flash auth-flash-error">{error}</p>
          <div className="social-section__error-actions">
            {onRetry && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>
                Try again
              </button>
            )}
            {seeAllHref && (
              <Link to={seeAllHref} className="btn btn-ghost btn-sm">
                {seeAllLabel} <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </section>
    );
  }

  // Determine what to render
  const hasItems = items && items.length > 0;
  const displayItems = maxItems && items ? items.slice(0, maxItems) : items;
  const hasMore = maxItems && items && items.length > maxItems;

  // Render empty state
  if (!hasItems && !children) {
    return (
      <section className={`social-section social-section--empty ${className}`}>
        <header className={`social-section__header ${headerClassName}`}>
          <h2>{title}</h2>
          {total !== undefined && (
            <p className="social-section__count">
              {total} {total === 1 ? "result" : "results"}
            </p>
          )}
          {seeAllHref && (
            <Link to={seeAllHref} className="social-section__see-all">
              {seeAllLabel} <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </header>
        <div className="social-section__empty">
          <p>{emptyMessage}</p>
          {emptyAction}
        </div>
      </section>
    );
  }

  return (
    <section className={`social-section ${className}`}>
      <header className={`social-section__header ${headerClassName}`}>
        <h2>{title}</h2>
        {total !== undefined && (
          <p className="social-section__count">
            {total} {total === 1 ? "result" : "results"}
          </p>
        )}
        {seeAllHref && (
          <Link to={seeAllHref} className="social-section__see-all">
            {seeAllLabel} <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </header>
      <div className={`social-section__content ${contentClassName}`}>
        {children || (
          <ul className="social-section__list" role="list">
            {displayItems?.map((item, index) => (
              <li key={index} className="social-section__item">
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>
      {hasMore && seeAllHref && (
        <footer className="social-section__footer">
          <Link to={seeAllHref} className="btn btn-ghost btn-sm">
            {seeAllLabel} ({items!.length - maxItems} more){" "}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </footer>
      )}
    </section>
  );
}
