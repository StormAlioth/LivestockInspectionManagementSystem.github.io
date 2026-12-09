export default function Pagination({ page, lastPage, total, onPage }) {
  if (!total) return null
  return (
    <nav className="pagination" aria-label="Pages">
      <span className="muted">{total} {total === 1 ? 'result' : 'results'}</span>
      <div>
        <button type="button" className="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <span className="page-count">Page {page} of {lastPage}</span>
        <button type="button" className="secondary" disabled={page >= lastPage} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </nav>
  )
}
