import React from 'react'
import ReactDOM from 'react-dom/client'
import './monacoSetup'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import './styles/globals.css'

// Import Monaco Editor CSS (required for proper rendering)
// Use the correct path for monaco-editor v0.48+
import 'monaco-editor/min/vs/editor/editor.main.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
)
