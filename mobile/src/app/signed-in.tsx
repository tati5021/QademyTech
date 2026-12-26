import { Redirect } from 'expo-router';

/** Where the site sends a sign-in back to (session.tsx reads its code); Android also opens it as a screen. */
export default function SignedIn() {
  return <Redirect href="/" />;
}
