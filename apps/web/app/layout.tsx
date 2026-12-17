import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './styles.css';

export const metadata: Metadata = {
  title: 'SwitchQR',
  description: 'QR codes for websites and print.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <a className="wordmark" href="/">
            <span className="wordmark-mark" aria-hidden="true" />
            SwitchQR
          </a>
        </header>
        {children}
      </body>
    </html>
  );
}
