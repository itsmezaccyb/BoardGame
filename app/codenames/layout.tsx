import { CodenamesThemeProvider } from '@/lib/codenames/theme';

export default function CodenamesLayout({ children }: { children: React.ReactNode }) {
  return <CodenamesThemeProvider>{children}</CodenamesThemeProvider>;
}
