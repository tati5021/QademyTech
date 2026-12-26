import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { Button, Notice } from '@/components/ui';
import { reportError, reportUncaught } from '@/lib/errors';
import { LanguageProvider, useT } from '@/lib/language';
import { LecturesProvider } from '@/lib/lectures';
import { useOpenedPush } from '@/lib/push';
import { SessionProvider, useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';

void SplashScreen.preventAutoHideAsync();
reportUncaught();

/** Shown in place of a screen that failed. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    SplashScreen.hide();
    reportError(error);
  }, [error]);
  return (
    <LanguageProvider>
      <Failed retry={() => void retry()} />
    </LanguageProvider>
  );
}
function Failed({ retry }: { retry: () => void }) {
  const t = useT();
  const c = useColors();
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: c.bg }}>
      <Notice text={t('Something went wrong. Please try again.')} action={<Button title={t('Try again')} onPress={retry} />} />
    </View>
  );
}

export default function Root() {
  return (
    <LanguageProvider>
      <SessionProvider>
        <LecturesProvider>
          <Screens />
        </LecturesProvider>
      </SessionProvider>
    </LanguageProvider>
  );
}

function Screens() {
  const c = useColors();
  const t = useT();
  const { user } = useSession();
  useOpenedPush(!!user);
  useEffect(() => {
    if (user !== undefined) SplashScreen.hide();
  }, [user]);
  if (user === undefined) return null;
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerStyle: { backgroundColor: c.bg }, headerTintColor: c.primary, headerTitleStyle: { color: c.text }, headerBackTitle: t('Back'), contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="course/[slug]" options={{ title: '' }} />
          <Stack.Screen name="lecture/[slug]/[page]" options={{ title: '' }} />
          <Stack.Screen name="site" options={{ title: '' }} />
        </Stack.Protected>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Screen name="signed-in" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}
