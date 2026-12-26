import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import type { NotificationList } from '@shared/inbox';
import { Button, Notice, Text } from '@/components/ui';
import { useLanguage } from '@/lib/language';
import { useSession } from '@/lib/session';
import { sitePath } from '@/lib/site';
import { useColors } from '@/lib/theme';
import { useLoaded } from '@/lib/use-loaded';
import { localeOf } from '@shared/site-language';

/** The notifications of the site's bell. */
export default function Notifications() {
  const { t, language } = useLanguage();
  const c = useColors();
  const router = useRouter();
  const { call } = useSession();
  const { value, setValue, error, loading, reload } = useLoaded(useCallback(() => call<NotificationList>('GET', '/notifications'), [call]));
  const [more, setMore] = useState(false);
  if (!value) return error ? <Notice text={t((error as Error).message)} action={<Button kind="quiet" title={t('Try again')} onPress={() => void reload()} busy={loading} />} /> : <Notice loading />;

  const readAll = () => {
    setValue({ ...value, unread: 0, notifications: value.notifications.map((n) => ({ ...n, read: true })) });
    call('POST', '/notifications/read-all').catch(() => void reload());
  };
  const open = (n: NotificationList['notifications'][number]) => {
    if (!n.read) {
      setValue({ ...value, unread: Math.max(0, value.unread - 1), notifications: value.notifications.map((k) => (k.id === n.id ? { ...k, read: true } : k)) });
      call('POST', `/notifications/${n.id}/read`).catch(() => {});
    }
    const to = sitePath(n.link);
    if (to) router.push({ pathname: '/site', params: { to } });
  };
  const older = async () => {
    if (!value.nextCursor || more) return;
    setMore(true);
    try {
      const next = await call<NotificationList>('GET', `/notifications?cursor=${encodeURIComponent(value.nextCursor)}`);
      setValue((now) => (now ? { ...next, notifications: [...now.notifications, ...next.notifications.filter((n) => !now.notifications.some((k) => k.id === n.id))] } : next));
    } catch {
      // the button stays for another try
    }
    setMore(false);
  };
  return (
    <FlatList
      data={value.notifications}
      keyExtractor={(n) => n.id}
      contentContainerStyle={{ flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} tintColor={c.primary} />}
      ListHeaderComponent={value.unread ? <View style={{ padding: 16 }}><Button kind="quiet" title={t('Mark all as read')} onPress={readAll} /></View> : undefined}
      ListEmptyComponent={<Notice title={t('No notifications')} text={t('Replies, reminders and news of your courses show up here.')} />}
      ListFooterComponent={value.nextCursor ? <View style={{ padding: 16 }}><Button kind="quiet" title={t('Show older')} onPress={() => void older()} busy={more} /></View> : undefined}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" onPress={() => open(item)} style={({ pressed }) => ({ padding: 16, gap: 4, borderBottomWidth: 1, borderBottomColor: c.border, backgroundColor: pressed ? c.muted : item.read ? c.bg : c.tint })}>
          <Text as={item.read ? 'body' : 'strong'}>{item.title}</Text>
          {item.body ? <Text as="small" tone="secondary" numberOfLines={3}>{item.body}</Text> : null}
          <Text as="small" tone="secondary">{item.read ? '' : `${t('Unread')} · `}{new Date(item.createdAt).toLocaleString(localeOf(language), { dateStyle: 'medium', timeStyle: 'short' })}</Text>
        </Pressable>
      )}
    />
  );
}
