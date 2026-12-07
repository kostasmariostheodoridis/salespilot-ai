import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import './globals.css';

export const metadata: Metadata = {
  title: 'SalesPilot AI',
  description: 'AI-Powered Sales CRM & Business Automation Platform',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const preference = (await cookies()).get('salespilot-theme')?.value;
  const theme = preference === 'light' || preference === 'dark' ? preference : 'system';
  return (
    <html lang="en" data-theme={theme}>
      <body>{children}</body>
    </html>
  );
}
