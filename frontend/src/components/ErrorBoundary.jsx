import { Component } from 'react'

// Without this, one rendering error anywhere leaves the whole page blank.
// Styles are inline on purpose, so this screen still looks right if the stylesheet is the problem.
const styles = {
  page: { minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#16110d', color: '#f4ede4', fontFamily: 'system-ui, sans-serif' },
  card: { maxWidth: 480, padding: 32, borderRadius: 24, border: '1px solid #3b2f25', background: '#211a14', textAlign: 'center' },
  title: { margin: '0 0 12px', fontSize: 24 },
  text: { margin: '0 0 24px', lineHeight: 1.6, color: '#cbbfae' },
  button: { minHeight: 44, padding: '0 22px', border: 0, borderRadius: 999, background: '#f28c28', color: '#1a1008', fontSize: 14, fontWeight: 700, cursor: 'pointer' },
}

export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error, info) {
    // Visible in the browser console (F12) so the cause can be found
    console.error('KalaSetu hit an unexpected error:', error, info?.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main style={styles.page} role="alert">
        <div style={styles.card}>
          <h1 style={styles.title}>Something went wrong</h1>
          <p style={styles.text}>This page hit an unexpected problem. Your sessions and credits are safe. Reload to try again, and if it keeps happening, let the team know what you were doing.</p>
          <button type="button" style={styles.button} onClick={() => window.location.reload()}>Reload page</button>
        </div>
      </main>
    )
  }
}
