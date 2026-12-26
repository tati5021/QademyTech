import { AuthPanel } from '@/components/auth/auth-panel';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Forgot password') };
}

export default async function ForgotPasswordPage() {
  const t = await getT();
  return (
    <AuthPanel title={t('Forgot your password?')} intro={t('Enter the email for your Qademy account and we’ll send you a link to choose a new password.')}>
      <ForgotPasswordForm />
    </AuthPanel>
  );
}
