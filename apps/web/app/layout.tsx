import { healthPath } from '@switchqr/shared';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DemoEntryLink } from '../components/demo-entry-link';
import { DraftCleanup } from '../components/draft-cleanup';
import './styles.css';

export const metadata: Metadata = {
  title: 'SwitchQR',
  description: 'QR codes for websites and print.',
};

function Wordmark() {
  return (
    <a className="wordmark" href="/">
      <svg
        className="wordmark__mark"
        viewBox="0 0 24 24"
        width="24"
        height="24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <rect x="3" y="3" width="8" height="8" rx="1.5" />
        <rect x="5.5" y="5.5" width="3" height="3" rx="0.5" fill="currentColor" stroke="none" />
        <path d="M15 3h6v6M21 15v6h-6M15 14h3v3h-3z" />
      </svg>
      <span>SwitchQR</span>
    </a>
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <DraftCleanup />
        <header className="site-header">
          <Wordmark />
        </header>
        {children}
        <footer className="site-footer">
          <p className="site-footer__tagline">Print once. Change anytime.</p>
          <nav className="site-footer__nav" aria-label="Site links">
            <DemoEntryLink>Demo workspace</DemoEntryLink>
            <a href="/design-system/">Design system</a>
            <a href={healthPath}>Service health</a>
          </nav>
        </footer>
      </body>
    </html>
  );
}
