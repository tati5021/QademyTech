import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { SectionList, View } from 'react-native';
import type { AppPage } from '@shared/app';
import { LectureRow } from '@/components/lecture-row';
import { Bar, Button, Notice, Text, type IconName } from '@/components/ui';
import { noConnection } from '@/lib/api';
import { keptPage } from '@/lib/kept';
import { useT } from '@/lib/language';
import { downloadKey, useLectures } from '@/lib/lectures';
import { useColors } from '@/lib/theme';
import { useLoaded } from '@/lib/use-loaded';

const iconOf = (p: AppPage): IconName => (p.video ? 'play-circle-outline' : p.kind === 'quiz' ? 'help-circle-outline' : p.kind === 'lab' ? 'code-tags' : p.kind === 'assignment' ? 'clipboard-text-outline' : 'file-document-outline');

/** A course's contents: study it online, or keep its lectures (FR-LRN-012). */
export default function Course() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const c = useColors();
  const router = useRouter();
  const { course, kept, downloads, keep, cancel, remove } = useLectures();
  const { value, error, loading, reload } = useLoaded(useCallback(() => course(slug), [course, slug]));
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

  const open = (pageId?: string | null) => router.push({ pathname: '/site', params: { to: `/learn/${value.slug}${pageId ? `#${pageId}` : ''}`, title: value.title } });
  const from = { slug: value.slug, title: value.title };
  const lessons = value.modules.flatMap((m) => m.lessons.map((l) => ({ module: m.title, title: l.title, data: l.pages })));
  const left = lessons.flatMap((l) => l.data.filter((p) => p.offline && !keptPage(kept, slug, p.id) && (downloads[downloadKey(slug, p.id)]?.state ?? 'failed') === 'failed').map((page) => ({ course: from, lesson: l.title, page })));
  return (
    <>
      <Stack.Screen options={{ title: value.title }} />
      <SectionList
        sections={lessons}
        keyExtractor={(p) => p.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 32 }}
        ListHeaderComponent={
          <View style={{ gap: 12, padding: 16 }}>
            <Text as="h1">{value.title}</Text>
            <Bar part={value.progressPct / 100} label={t('Progress')} />
            <Text as="small" tone="secondary">{t('{n}% complete', { n: value.progressPct })}</Text>
            <Button title={value.progressPct ? t('Continue') : t('Start the course')} onPress={() => open(value.resumePageId)} />
            {left.length ? <Button kind="quiet" icon="download-outline" title={left.length === 1 ? t('Download 1 lecture') : t('Download {n} lectures', { n: left.length })} onPress={() => keep(left)} /> : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 4, backgroundColor: c.bg }}>
            <Text as="small" tone="secondary">{section.module}</Text>
            <Text as="h2">{section.title}</Text>
          </View>
        )}
        renderItem={({ item, section }) => {
          const mine = keptPage(kept, slug, item.id);
          return (
            <LectureRow
              title={item.title}
              icon={iconOf(item)}
              seconds={item.seconds}
              completed={item.completed || !!mine?.completed}
              note={item.offline ? undefined : t('Needs a connection')}
              kept={mine ? mine.bytes : null}
              download={downloads[downloadKey(slug, item.id)]}
              onOpen={() => (mine ? router.push({ pathname: '/lecture/[slug]/[page]', params: { slug, page: item.id } }) : open(item.id))}
              onKeep={item.offline ? () => keep([{ course: from, lesson: section.title, page: item }]) : undefined}
              onCancel={() => cancel(slug, item.id)}
              onRemove={() => remove(slug, item.id)}
            />
          );
        }}
      />
    </>
  );
}
