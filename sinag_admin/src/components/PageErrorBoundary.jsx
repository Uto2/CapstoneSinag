import { Component } from 'react';

export default class PageErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
        <section className="section-card" role="alert" style={{ maxWidth: 480, width: '100%', margin: 0, padding: 28 }}>
          <h1 style={{ fontSize: 22, color: 'var(--text-primary)' }}>This page could not load</h1>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            A page update or loading error interrupted this screen. Reload to try again.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16, marginTop: 20 }}>
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload page</button>
            <a href="/" style={{ color: 'var(--text-secondary)' }}>Return to home</a>
          </div>
        </section>
      </main>
    );
  }
}
