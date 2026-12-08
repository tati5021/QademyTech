import { AuthPanel } from '@/components/auth/auth-panel';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';

export const metadata = { title: 'Choose a new password', referrer: 'no-referrer' };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token } = await searchParams;
  return (
    <AuthPanel title="Choose a new password" intro="Your new password must meet every rule below.">
      <ResetPasswordForm token={typeof token === 'string' ? token : ''} />
    </AuthPanel>
  );
}
