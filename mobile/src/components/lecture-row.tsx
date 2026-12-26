import { Pressable, View } from 'react-native';
import { useT } from '@/lib/language';
import { clock, sizeText } from '@/lib/kept';
import type { Download } from '@/lib/lectures';
import { useColors } from '@/lib/theme';
import { Bar, Glyph, IconButton, Text, type IconName } from './ui';

interface Props {
  title: string;
  icon: IconName;
  seconds: number;
  completed: boolean;
  /** Shown after its length, such as "Needs a connection". */
  note?: string;
  /** Bytes on the phone once kept; null when it is not. */
  kept: number | null;
  download?: Download;
  onOpen?: () => void;
  onKeep?: () => void;
  onCancel?: () => void;
  onRemove?: () => void;
}

/** One lecture in a list: open it, and keep it on the phone or remove it. */
export function LectureRow({ title, icon, seconds, completed, note, kept, download, onOpen, onKeep, onCancel, onRemove }: Props) {
  const c = useColors();
  const t = useT();
  const failed = download?.state === 'failed';
  const busy = download && !failed;
  const facts = [completed ? t('Completed') : null, seconds ? clock(seconds) : null, kept !== null ? t('Downloaded, {size}', { size: sizeText(kept) }) : null, note ?? null, download?.state === 'waiting' ? t('Waiting to download') : download?.state === 'preparing' ? t('Preparing the download') : null].filter(Boolean).join(' · ');
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: c.border, paddingVertical: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !onOpen }} disabled={!onOpen} onPress={onOpen} style={({ pressed }) => ({ flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingVertical: 6, opacity: onOpen ? 1 : 0.6, backgroundColor: pressed ? c.subtle : 'transparent' })}>
          <Glyph name={completed ? 'check-circle' : icon} size={22} color={completed ? c.success : c.secondary} />
          <View style={{ flex: 1 }}>
            <Text>{title}</Text>
            {facts ? <Text as="small" tone="secondary">{facts}</Text> : null}
          </View>
        </Pressable>
        {busy && onCancel ? (
          <IconButton icon="close" tone="secondary" label={t('Stop downloading {title}', { title })} onPress={onCancel} />
        ) : kept !== null && onRemove ? (
          <IconButton icon="trash-can-outline" tone="secondary" label={t('Remove {title} from this phone', { title })} onPress={onRemove} />
        ) : onKeep ? (
          <IconButton icon={failed ? 'refresh' : 'download-outline'} label={failed ? t('Try downloading {title} again', { title }) : t('Download {title}', { title })} onPress={onKeep} />
        ) : null}
      </View>
      {download?.state === 'running' ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <Bar part={download.part} label={t('Downloading {title}', { title })} />
        </View>
      ) : null}
      {download?.state === 'failed' ? <Text as="small" tone="danger" accessibilityRole="alert" style={{ paddingHorizontal: 16, paddingBottom: 8 }}>{t(download.reason)}</Text> : null}
    </View>
  );
}
