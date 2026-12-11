import './globals.css';
export const metadata = {
  title: 'GradePath — A clearer path to your goals',
  description: 'Know where you stand. Plan your semester, explore your target CGPA, and find the exam score you need. Private, on your device.',
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#edf3f0' };
export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
