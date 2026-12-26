import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glyph, type IconName } from '@/components/ui';
import { useT } from '@/lib/language';
import { useColors } from '@/lib/theme';

const TABS: [string, string, IconName][] = [
  ['index', 'My learning', 'book-open-variant'],
  ['downloads', 'Downloads', 'download'],
  ['notifications', 'Notifications', 'bell-outline'],
  ['account', 'Account', 'account-outline'],
];

export default function TabsLayout() {
  const c = useColors();
  const t = useT();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{ headerStyle: { backgroundColor: c.bg }, headerTitleStyle: { color: c.text }, tabBarActiveTintColor: c.primary, tabBarInactiveTintColor: c.secondary, tabBarLabelStyle: { fontSize: 12, lineHeight: 20 }, tabBarStyle: { height: 64 + bottom, backgroundColor: c.bg, borderTopColor: c.border }, sceneStyle: { backgroundColor: c.bg } }}>
      {TABS.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{ title: t(title), tabBarIcon: ({ color, size }) => <Glyph name={icon} size={size} color={color as string} /> }} />
      ))}
    </Tabs>
  );
}
