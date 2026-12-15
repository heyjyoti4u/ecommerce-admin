export default function OfflinePage() {
  return (
    <main className="offline-page">
      <div className="offline-card">
        <span className="offline-mark" aria-hidden="true">O</span>
        <p className="eyebrow">ORO OPERATIONS</p>
        <h1>You&apos;re offline</h1>
        <p className="muted">Reconnect to the internet to access your store dashboard. For your security, admin data is never saved for offline use.</p>
        <a className="primary-button" href="/login">Try again</a>
      </div>
    </main>
  )
}
