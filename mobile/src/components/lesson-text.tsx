import * as WebBrowser from 'expo-web-browser';
import { WebView } from 'react-native-webview';
import { lessonHtml } from '@/lib/lesson-html';
import { useColors, useDark } from '@/lib/theme';

/** The text of a kept lesson. Its links open in the browser. */
export function LessonText({ title, html }: { title: string; html: string }) {
  const c = useColors();
  const dark = useDark();
  return (
    <WebView
      style={{ flex: 1, backgroundColor: c.bg }}
      source={{ html: lessonHtml(title, html, c, dark) }}
      originWhitelist={['*']}
      javaScriptEnabled={false}
      allowFileAccess={false}
      onShouldStartLoadWithRequest={({ url }) => {
        if (!/^https?:\/\//.test(url)) return url.startsWith('about:') || url.startsWith('data:');
        void WebBrowser.openBrowserAsync(url);
        return false;
      }}
    />
  );
}
