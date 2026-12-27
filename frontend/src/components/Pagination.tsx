interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number, direction: 'next' | 'prev' | 'jump') => void;
}

export function Pagination({
  currentPage,
  totalPages,
  onPageChange,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  // Generate page numbers to show
  const getPageNumbers = () => {
    const pages: Array<number | 'ellipsis-start' | 'ellipsis-end'> = [];
    const showEllipsisThreshold = 7;

    if (totalPages <= showEllipsisThreshold) {
      // Show all pages if total is small
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Always show first page
      pages.push(1);

      if (currentPage > 3) {
        pages.push('ellipsis-start');
      }

      // Show pages around current
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      if (currentPage < totalPages - 2) {
        pages.push('ellipsis-end');
      }

      // Always show last page
      pages.push(totalPages);
    }

    return pages;
  };

  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-center gap-2 mt-10"
    >
      <button
        type="button"
        className="btn btn-outline btn-sm text-sm font-medium border border-base-300 hover:bg-neutral"
        onClick={() => onPageChange(currentPage - 1, 'prev')}
        disabled={currentPage === 1}
        aria-label="Previous page"
      >
        <span aria-hidden="true">&larr;</span>
        <span className="sr-only sm:not-sr-only sm:ml-1">Prev</span>
      </button>

      <div className="flex items-center gap-1">
        {getPageNumbers().map(page =>
          typeof page === 'string' ? (
            <span key={page} className="px-2 text-muted">
              ...
            </span>
          ) : (
            <button
              type="button"
              key={page}
              onClick={() => onPageChange(page, 'jump')}
              aria-label={`Page ${page}`}
              aria-current={page === currentPage ? 'page' : undefined}
              className={`btn btn-sm text-sm font-medium min-w-9 ${page === currentPage ? 'btn-primary' : 'btn-ghost'}`}
            >
              {page}
            </button>
          ),
        )}
      </div>

      <button
        type="button"
        className="btn btn-outline btn-sm text-sm font-medium border border-base-300 hover:bg-neutral"
        onClick={() => onPageChange(currentPage + 1, 'next')}
        disabled={currentPage === totalPages}
        aria-label="Next page"
      >
        <span className="sr-only sm:not-sr-only sm:mr-1">Next</span>
        <span aria-hidden="true">&rarr;</span>
      </button>
    </nav>
  );
}
