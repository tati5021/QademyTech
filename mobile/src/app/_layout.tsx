import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { LanguageProvider, useT } from '@/lib/language';
import { LecturesProvider } from '@/lib/lectures';
import { useOpenedPush } from '@/lib/push';
import { SessionProvider, useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';

void SplashScreen.preventAutoHideAsync();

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
