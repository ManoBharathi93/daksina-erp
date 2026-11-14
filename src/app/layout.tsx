import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DAKSINA TECHNO FAB - Operations & Financial Systems',
  description:
    'Production Operations, Attendance, Payroll, and Financial Systems for Daksina Techno Fab.',
  icons: {
    icon: '/branding/logo.svg',
    apple: '/branding/logo.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#BC2229',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F8F9FA] text-[#424143] antialiased">
        {children}
      </body>
    </html>
  );
}
