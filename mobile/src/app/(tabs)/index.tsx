import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Pressable, RefreshControl } from 'react-native';
import type { MyCourse } from '@shared/learning';
import { Bar, Button, Notice, Text } from '@/components/ui';
import { noConnection } from '@/lib/api';
import { useT } from '@/lib/language';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useLoaded } from '@/lib/use-loaded';

/** The learner's courses with their progress. */
export default function MyLearning() {
  const t = useT();
  const c = useColors();
  const router = useRouter();
  const { call } = useSession();
  const { value, error, loading, reload } = useLoaded(useCallback(() => call<MyCourse[]>('GET', '/learning/my-courses'), [call]));
  if (!value)
    return error ? (
      <Notice
        title={noConnection(error) ? t('You are offline') : undefined}
        text={noConnection(error) ? t('The lectures you downloaded still work.') : t((error as Error).message)}
        action={
          <>
            {noConnection(error) ? <Button title={t('Open downloads')} onPress={() => router.navigate('/downloads')} /> : null}
            <Button kind="quiet" title={t('Try again')} onPress={() => void reload()} busy={loading} />
          </>
        }
      />
    ) : (
      <Notice loading />
    );
  return (
    <FlatList
      data={value.filter((k) => k.access !== 'ended')}
      keyExtractor={(k) => k.slug}
      contentContainerStyle={{ flexGrow: 1, gap: 12, padding: 16 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} tintColor={c.primary} />}
      ListEmptyComponent={<Notice title={t('No courses yet')} text={t('Courses you join on the Qademy website show up here.')} />}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/course/[slug]', params: { slug: item.slug } })} style={({ pressed }) => ({ borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 16, gap: 8, backgroundColor: pressed ? c.subtle : c.bg })}>
          <Text as="h2" accessibilityRole="none">{item.title}</Text>
          {item.resumePageTitle && !item.completedAt ? <Text as="small" tone="secondary">{t('Next: {title}', { title: item.resumePageTitle })}</Text> : null}
          <Bar part={item.progressPct / 100} label={t('Progress')} />
          <Text as="small" tone={item.completedAt ? 'success' : 'secondary'}>{item.completedAt ? t('Completed') : t('{n}% complete', { n: item.progressPct })}</Text>
        </Pressable>
      )}
    />
  );
}
