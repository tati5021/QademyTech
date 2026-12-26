import { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Text } from '@/components/ui';
import { useLanguage } from '@/lib/language';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';

export default function Welcome() {
  const { t, language, choose } = useLanguage();
  const { signIn } = useSession();
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = async () => {
    setBusy(true);
    setError('');
    try {
      await signIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
    setBusy(false);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 16, padding: 24, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
        <Image source={require('../../assets/splash.png')} accessibilityIgnoresInvertColors alt="" style={{ width: 72, height: 72 }} />
        <Text as="h1">{t('Learn anywhere with Qademy')}</Text>
        <Text tone="secondary">{t('Continue your courses on your phone, and keep lectures to watch without a connection.')}</Text>
        <Button title={t('Log in')} onPress={() => void start()} busy={busy} />
        <Text as="small" tone="secondary">{t('Your browser opens to log in or create an account, then brings you back.')}</Text>
        {error ? <Text tone="danger" accessibilityRole="alert">{t(error)}</Text> : null}
        <View style={{ marginTop: 16 }}>
          <Button kind="quiet" title={language === 'hi' ? 'English' : 'हिन्दी'} onPress={() => choose(language === 'hi' ? 'en' : 'hi')} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
