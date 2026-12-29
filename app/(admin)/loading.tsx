export default function Loading() {
  return <div className="page-wrap" aria-busy="true" aria-label="Loading">
    <div className="skeleton skeleton-title" />
    <div className="skeleton skeleton-line" />
    <div className="skeleton skeleton-block" />
  </div>
}
