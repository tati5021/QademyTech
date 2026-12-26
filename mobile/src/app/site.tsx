import { Stack, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { WebView } from 'react-native-webview';
import { APP_USER_AGENT } from '@shared/app';
import { Button, Notice } from '@/components/ui';
import { useT } from '@/lib/language';
import { useSession } from '@/lib/session';
import { SITE, sitePath } from '@/lib/site';
import { useColors } from '@/lib/theme';
import { useLoaded } from '@/lib/use-loaded';

/** Pages where something is bought: the app stores want these in the browser, not in the app. */
const BUYING = /^\/(?:cart|checkout|pricing|business\/buy|courses\/[^/]+\/gift)(?:[/?#]|$)/;

/** A page of the site inside the app, signed in as the same person: the course player, a discussion, a certificate. */
export default function Site() {
  const { to, title } = useLocalSearchParams<{ to: string; title?: string }>();
  const t = useT();
  const c = useColors();
  const { call } = useSession();
  const navigation = useNavigation();
  const path = sitePath(to) ?? '/my-learning';
  const view = useRef<WebView<object>>(null);
  const back = useRef(false);
  const [broken, setBroken] = useState(false);
  // The code signs this page in once; a page that is already open is not signed in again.
  const opened = useRef<string | null>(null);
  const load = useCallback(async () => {
    opened.current ??= `${SITE}/app/enter?${new URLSearchParams({ code: (await call<{ code: string }>('POST', '/app/page-code')).code, to: path })}`;
    return opened.current;
  }, [call, path]);
  const { value: address, setValue, error, loading, reload } = useLoaded(load);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!back.current) return false;
        view.current?.goBack();
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  const again = () => {
    opened.current = null;
    setValue(null);
    setBroken(false);
    void reload();
  };
  return (
    <>
      <Stack.Screen options={{ title: title ?? 'Qademy' }} />
      {error || broken ? (
        <Notice text={t(error ? (error as Error).message : 'Qademy can’t be reached. Check your connection and try again.')} action={<Button title={t('Try again')} onPress={again} busy={loading} />} />
      ) : !address ? (
        <Notice loading />
      ) : (
        <WebView<object>
          ref={view}
          source={{ uri: address }}
          style={{ flex: 1, backgroundColor: c.bg }}
          applicationNameForUserAgent={`${APP_USER_AGENT}1.0`}
          incognito // its sign-in ends with the page: the app's own is what lasts
          allowsInlineMediaPlayback
          allowsFullscreenVideo
          allowsBackForwardNavigationGestures
          setSupportMultipleWindows={false}
          startInLoadingState
          renderLoading={() => <Notice loading />}
          onNavigationStateChange={(s) => {
            back.current = s.canGoBack;
            if (!title && s.title && !s.loading) navigation.setOptions({ title: s.title });
          }}
          onError={() => setBroken(true)}
          onHttpError={({ nativeEvent }) => nativeEvent.url.startsWith(`${SITE}/app/enter`) && setBroken(true)}
          onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
            if (isTopFrame === false || url.startsWith('about:')) return true; // a video of YouTube inside a lesson
            const inside = sitePath(url);
            if (inside && !BUYING.test(inside)) return true;
            if (/^https?:\/\//.test(url)) void WebBrowser.openBrowserAsync(url);
            return false;
          }}
        />
      )}
    </>
  );
}
