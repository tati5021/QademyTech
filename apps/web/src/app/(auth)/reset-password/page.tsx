import { AuthPanel } from '@/components/auth/auth-panel';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Choose a new password'), referrer: 'no-referrer' };
}

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  const { token } = await searchParams;
  return (
    <AuthPanel title={t('Choose a new password')} intro={t('Your new password must meet every rule below.')}>
      <ResetPasswordForm token={typeof token === 'string' ? token : ''} />
    </AuthPanel>
  );
}
