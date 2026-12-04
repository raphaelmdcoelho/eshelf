import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@grass-ds/tokens/tokens.css'
import '@grass-ds/css/fonts.css'
import '@grass-ds/css/grass.css'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
