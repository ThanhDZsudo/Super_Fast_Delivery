import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CookieConsentProvider } from './store/CookieConsentContext';
import { ThemeProvider } from './store/ThemeContext';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CookieConsentProvider>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </CookieConsentProvider>
  </StrictMode>,
);
