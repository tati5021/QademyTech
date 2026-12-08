import { AuthPanel } from '@/components/auth/auth-panel';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';

export const metadata = { title: 'Forgot password' };

export default function ForgotPasswordPage() {
  return (
    <AuthPanel title="Forgot your password?" intro="Enter the email for your Qademy account and we’ll send you a link to choose a new password.">
      <ForgotPasswordForm />
    </AuthPanel>
  );
}
