import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kirana ERP — Retail Inventory, Cold-Chain & GST POS',
  description:
    'Indian B2B Retail ERP with append-only FEFO inventory ledger, space tracking, and tax-profile-aware POS billing.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
