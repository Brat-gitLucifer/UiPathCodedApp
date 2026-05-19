import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <main className="page-shell">
          <section className="glass-card">
            <h1>UI Runtime Error</h1>
            <p className="status">{String(this.state.error.message || this.state.error)}</p>
            <p className="status">Open browser dev tools console for stack trace.</p>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}

const rootNode = document.getElementById('root');

if (!rootNode) {
  throw new Error('Root mount node #root not found in index.html');
}

createRoot(rootNode).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
