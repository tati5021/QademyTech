import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { SITE_LANGUAGES } from '@shared/site-language';
import { Button, Text } from '@/components/ui';
import { useLanguage } from '@/lib/language';
import { useLectures } from '@/lib/lectures';
import { usePush } from '@/lib/push';
import { useSession } from '@/lib/session';

export default function Account() {
  const { t, language, choose } = useLanguage();
  const { user, signOut } = useSession();
  const { kept } = useLectures();
  const { state, turnOn } = usePush(t);
  const router = useRouter();
  const [leaving, setLeaving] = useState<'ask' | 'busy' | null>(null);
  const site = (to: string, title: string) => router.push({ pathname: '/site', params: { to, title } });
  const leave = async () => {
    setLeaving('busy');
    await signOut();
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 28 }}>
      <View style={{ gap: 4 }}>
        <Text as="h1">{user?.name}</Text>
        <Text tone="secondary">{user?.email}</Text>
        <View style={{ marginTop: 12 }}>
          <Button kind="quiet" title={t('Account settings')} onPress={() => site('/account', t('Account'))} />
        </View>
        <View style={{ marginTop: 12 }}>
          <Button kind="quiet" title={t('Privacy policy')} onPress={() => site('/privacy', t('Privacy policy'))} />
        </View>
        <View style={{ marginTop: 12 }}>
          <Button kind="quiet" title={t('Terms of Use')} onPress={() => site('/terms', t('Terms of Use'))} />
        </View>
      </View>
      <View style={{ gap: 12 }}>
        <Text as="h2">{t('Notifications on this phone')}</Text>
        <Text tone="secondary">
          {state === 'on' ? t('Reminders and replies come to this phone.') : state === 'refused' ? t('Notifications are turned off for Qademy in the phone’s settings.') : state === 'unavailable' ? t('This phone can’t get notifications from this version of the app.') : t('Get reminders to study, and replies to your questions, on this phone.')}
        </Text>
        {state === 'ask' ? <Button title={t('Turn on notifications')} onPress={() => void turnOn()} /> : null}
        {state === 'refused' ? <Button kind="quiet" title={t('Open the phone’s settings')} onPress={() => void Linking.openSettings()} /> : null}
        {state === 'on' ? <Button kind="quiet" title={t('Choose which ones')} onPress={() => site('/account#notifications', t('Account'))} /> : null}
      </View>
      <View style={{ gap: 12 }}>
        <Text as="h2">{t('Language')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {SITE_LANGUAGES.map((l) => (
            <Button key={l.code} kind={l.code === language ? 'primary' : 'quiet'} icon={l.code === language ? 'check' : undefined} title={l.name} onPress={() => choose(l.code)} />
          ))}
        </View>
      </View>
      <View style={{ gap: 12 }}>
        {leaving ? (
          <>
            <Text accessibilityRole="alert">{kept.courses.length ? t('Logging out removes your downloaded lectures from this phone.') : t('Log out of Qademy on this phone?')}</Text>
            <Button kind="danger" title={t('Log out')} onPress={() => void leave()} busy={leaving === 'busy'} />
            <Button kind="quiet" title={t('Stay logged in')} onPress={() => setLeaving(null)} />
          </>
        ) : (
          <Button kind="danger" title={t('Log out')} onPress={() => setLeaving('ask')} />
        )}
      </View>
    </ScrollView>
  );
}
