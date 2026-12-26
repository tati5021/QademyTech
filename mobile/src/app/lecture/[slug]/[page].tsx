import { useEventListener } from 'expo';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { AppOfflinePage } from '@shared/app';
import { LECTURE_COMPLETE_THRESHOLD } from '@shared/course';
import { activeLine, parseVtt } from '@shared/transcript';
import { LessonText } from '@/components/lesson-text';
import { Button, Notice, Text } from '@/components/ui';
import { readPage, videoUri } from '@/lib/files';
import { daysLeft, keptPage } from '@/lib/kept';
import { useLanguage } from '@/lib/language';
import { useLectures } from '@/lib/lectures';
import { useColors } from '@/lib/theme';

/** A lecture kept on the phone, opened with or without a connection (FR-LRN-012). */
export default function Lecture() {
  const { slug, page: pageId } = useLocalSearchParams<{ slug: string; page: string }>();
  const { t } = useLanguage();
  const router = useRouter();
  const { ready, kept, complete } = useLectures();
  const entry = keptPage(kept, slug, pageId);
  const course = kept.courses.find((k) => k.slug === slug);
  const [page, setPage] = useState<AppOfflinePage | null | undefined>();
  useEffect(() => {
    let current = true;
    readPage(slug, pageId).then((text) => current && setPage(text ? (JSON.parse(text) as AppOfflinePage) : null), () => current && setPage(null));
    return () => {
      current = false;
    };
  }, [slug, pageId]);
  const uri = useMemo(() => videoUri(slug, pageId), [slug, pageId]);

  if (!ready || page === undefined) return <Notice loading />;
  if (!entry || !course || !page || (entry.video && !uri)) return <Notice title={t('This lecture isn’t on this phone')} text={t('Download it again from the course.')} action={<Button title={t('My learning')} onPress={() => router.navigate('/')} />} />;
  if (!daysLeft(course, Date.now())) return <Notice title={t('Connect to the internet once')} text={t('Qademy checks now and then that the course is still yours. After that your downloads open again.')} />;

  const next = course.pages[course.pages.indexOf(entry) + 1];
  const done = () => complete(slug, pageId);
  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: entry.title }} />
      {uri ? <Video key={uri} uri={uri} page={page} onWatched={done} /> : null}
      <LessonText title={entry.title} html={page.html} />
      <View style={{ padding: 12, gap: 8 }}>
        {entry.completed ? <Text tone="success" accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{t('Completed')}</Text> : <Button kind="quiet" title={t('Mark as complete')} onPress={done} />}
        {next ? <Button title={t('Next: {title}', { title: next.title })} onPress={() => router.replace({ pathname: '/lecture/[slug]/[page]', params: { slug, page: next.id } })} /> : null}
      </View>
    </View>
  );
}

function Video({ uri, page, onWatched }: { uri: string; page: AppOfflinePage; onWatched: () => void }) {
  const c = useColors();
  const { t, language } = useLanguage();
  const { width, height } = useWindowDimensions();
  const [captions, setCaptions] = useState(true);
  const [line, setLine] = useState('');
  const track = page.captions.find((k) => k.lang.split('-')[0] === language) ?? page.captions[0];
  const lines = useMemo(() => (track ? (parseVtt(track.vtt) ?? []) : []), [track]);
  const watched = useRef(false);
  const player = useVideoPlayer(uri, (p) => {
    p.timeUpdateEventInterval = 0.25;
  });
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    const at = activeLine(lines, currentTime);
    setLine(at < 0 || currentTime > lines[at].end ? '' : lines[at].text);
    if (!watched.current && player.duration > 0 && currentTime / player.duration >= LECTURE_COMPLETE_THRESHOLD) {
      watched.current = true;
      onWatched();
    }
  });
  return (
    <View style={{ backgroundColor: '#000000' }}>
      <VideoView player={player} accessibilityLabel={t('Video: {title}', { title: page.title })} allowsPictureInPicture contentFit="contain" style={{ width: '100%', height: Math.min((width * 9) / 16, height * 0.5) }} />
      {lines.length ? (
        <View style={{ backgroundColor: c.subtle, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6, minHeight: 60 }}>
          <Text style={{ flex: 1 }}>{captions ? line : ''}</Text>
          <Button kind="quiet" title={captions ? t('Hide subtitles') : t('Show subtitles')} onPress={() => setCaptions(!captions)} />
        </View>
      ) : null}
    </View>
  );
}
