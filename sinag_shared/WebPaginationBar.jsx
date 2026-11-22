/**
 * Shared accessible pagination bar for SINAG web admin tables (sinag_admin & sinag_appadmin).
 * Supports compact numbered page buttons with ellipses, rows-per-page selector, and range summary.
 */
function buildPageTokens(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('ellipsis-left');
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push('ellipsis-right');
  pages.push(total);
  return pages;
}

export default function WebPaginationBar({
  page = 1,
  pageSize = 20,
  total = 0,
  totalPages = 1,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  itemLabel = 'items',
  loading = false,
}) {
  const safeTotal = Math.max(0, Number(total) || 0);
  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const safePage = Math.min(Math.max(1, Number(page) || 1), safeTotalPages);
  const startItem = safeTotal === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = safeTotal === 0 ? 0 : Math.min(safePage * pageSize, safeTotal);
  const tokens = buildPageTokens(safePage, safeTotalPages);

  return (
    <div className="sinag-pagination-bar">
      <div className="sinag-pagination-summary">
        {safeTotal === 0 ? (
          <span>No {itemLabel} found</span>
        ) : (
          <span>
            Showing <strong>{startItem.toLocaleString()}–{endItem.toLocaleString()}</strong> of{' '}
            <strong>{safeTotal.toLocaleString()}</strong> {itemLabel}
          </span>
        )}
      </div>

      <div className="sinag-pagination-controls">
        {onPageSizeChange && (
          <label className="sinag-pagination-size">
            <span>Rows</span>
            <select
              aria-label={`Rows per page for ${itemLabel}`}
              value={pageSize}
              disabled={loading}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}

        <nav className="sinag-pagination-nav" aria-label="Pagination">
          <button
            type="button"
            className="sinag-page-btn"
            disabled={loading || safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Previous page"
          >
            Prev
          </button>

          {tokens.map((tok) =>
            typeof tok === 'string' ? (
              <span key={tok} className="sinag-page-ellipsis" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={tok}
                type="button"
                className={`sinag-page-btn${tok === safePage ? ' active' : ''}`}
                disabled={loading}
                aria-current={tok === safePage ? 'page' : undefined}
                onClick={() => tok !== safePage && onPageChange(tok)}
              >
                {tok}
              </button>
            )
          )}

          <button
            type="button"
            className="sinag-page-btn"
            disabled={loading || safePage >= safeTotalPages}
            onClick={() => onPageChange(safePage + 1)}
            aria-label="Next page"
          >
            Next
          </button>
        </nav>
      </div>
    </div>
  );
}
