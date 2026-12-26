import { useRouter } from 'expo-router';
import { SectionList, View } from 'react-native';
import { LectureRow } from '@/components/lecture-row';
import { Button, Notice, Text } from '@/components/ui';
import { daysLeft, keptBytes, sizeText } from '@/lib/kept';
import { useT } from '@/lib/language';
import { downloadKey, useLectures } from '@/lib/lectures';

/** The lectures on this phone, which open without a connection. */
export default function Downloads() {
  const t = useT();
  const router = useRouter();
  const { ready, kept, downloads, remove, removeCourse } = useLectures();
  if (!ready) return <Notice loading />;
  if (!kept.courses.length) return <Notice title={t('No downloads yet')} text={Object.keys(downloads).length ? t('Your lectures are being downloaded.') : t('Open a course and press the download button beside a lecture. It then plays without a connection.')} action={<Button title={t('My learning')} onPress={() => router.navigate('/')} />} />;
  return (
    <SectionList
      sections={kept.courses.map((course) => ({ course, days: daysLeft(course, Date.now()), data: course.pages }))}
      keyExtractor={(p) => p.id}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={{ paddingBottom: 32 }}
      ListHeaderComponent={<Text as="small" tone="secondary" style={{ padding: 16, paddingBottom: 0 }}>{t('{size} used on this phone', { size: sizeText(keptBytes(kept)) })}</Text>}
      renderSectionHeader={({ section: { course, days } }) => (
        <View style={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 4, gap: 2 }}>
          <Text as="h2">{course.title}</Text>
          <Text as="small" tone={days ? 'secondary' : 'danger'}>{days ? (days === 1 ? t('Open without a connection for 1 more day') : t('Open without a connection for {n} more days', { n: days })) : t('Connect to the internet once to open these again.')}</Text>
        </View>
      )}
      renderItem={({ item, section: { course, days } }) => (
        <LectureRow
          title={item.title}
          icon={item.video ? 'play-circle-outline' : 'file-document-outline'}
          seconds={item.seconds}
          completed={item.completed}
          kept={item.bytes}
          download={downloads[downloadKey(course.slug, item.id)]}
          onOpen={days ? () => router.push({ pathname: '/lecture/[slug]/[page]', params: { slug: course.slug, page: item.id } }) : undefined}
          onRemove={() => remove(course.slug, item.id)}
        />
      )}
      renderSectionFooter={({ section: { course } }) => (
        <View style={{ padding: 16 }}>
          <Button kind="danger" title={t('Remove all of this course')} label={`${t('Remove all of this course')}: ${course.title}`} onPress={() => removeCourse(course.slug)} />
        </View>
      )}
    />
  );
}
