import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Workspace | SwitchQR',
};

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return children;
}
