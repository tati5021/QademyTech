import { RefreshBar } from '@/components/refresh-button';

/** Every screen here gets a Refresh button, to load the latest courses, reviews and statuses. */
export default function RefreshLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RefreshBar />
      {children}
    </>
  );
}
