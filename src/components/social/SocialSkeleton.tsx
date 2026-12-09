/**
 * Loading skeleton for the social pages (Friends, Friend Requests, Followers,
 * Following, Blocked Accounts). Mirrors the page header and list rows so the
 * first paint stays close to the loaded layout instead of flashing a bare
 * "Loading…" message. Purely presentational: the parent keeps ownership of the
 * fetch lifecycle and swaps this out when data arrives.
 */
export function SocialSkeleton({
  heading = "Loading…",
  rows = 5,
  hasTabs = false,
}: {
  heading?: string;
  rows?: number;
  hasTabs?: boolean;
}) {
  return (
    <main className="page social-skeleton-page" aria-busy="true">
      <header className="page-header social-skeleton__header">
        <h1>{heading}</h1>
        {hasTabs && (
          <div className="social-skeleton__tabs" aria-hidden="true">
            <span className="social-skeleton__pill" />
            <span className="social-skeleton__pill" />
          </div>
        )}
      </header>

      <div className="social-skeleton__toolbar" aria-hidden="true">
        <span className="social-skeleton__search" />
      </div>

      <ul className="social-skeleton__list" role="status" aria-label={heading}>
        {Array.from({ length: rows }, (_, index) => (
          <li key={index} className="social-skeleton__row">
            <span className="social-skeleton__avatar" aria-hidden="true" />
            <div className="social-skeleton__text">
              <span className="social-skeleton__line social-skeleton__line--name" />
              <span className="social-skeleton__line social-skeleton__line--meta" />
            </div>
            <span className="social-skeleton__action" aria-hidden="true" />
          </li>
        ))}
      </ul>
    </main>
  );
}
