import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { pdfReaderHtml } from '../lib/pdfReaderHtml';

type Props = { uri: string; page: number; onRendered: (page: number, total: number) => void };

export default function PdfPageCanvas({ uri, page, onRendered }: Props) {
  const frame = useRef<any>(null);
  const native = useRef<any>(null);
  const latest = useRef({ page, onRendered });
  latest.current = { page, onRendered };
  const [html, setHtml] = useState('');
  const [error, setError] = useState(false);
  const htmlSource = useMemo(() => ({ html }), [html]);
  const sendPage = () => {
    const message = JSON.stringify({ type: 'sinag-pdf-page', page: latest.current.page });
    if (Platform.OS === 'web') frame.current?.contentWindow?.postMessage(message, '*');
    else native.current?.postMessage(message);
  };
  const receive = (raw: string) => {
    try {
      const message = JSON.parse(raw);
      if (message.type !== 'sinag-pdf') return;
      if (message.error) { setError(true); return; }
      if (!Number.isInteger(message.page) || !Number.isInteger(message.total)) return;
      latest.current.onRendered(message.page, message.total);
    } catch {}
  };
  useEffect(() => {
    let cancelled = false;
    setHtml(''); setError(false);
    (async () => {
      let base64: string;
      if (Platform.OS === 'web') {
        const response = await fetch(uri);
        if (!response.ok) throw new Error('PDF unavailable');
        const blob = await response.blob();
        base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      } else if (uri.startsWith('file:')) {
        const { File } = await import('expo-file-system');
        base64 = await new File(uri).base64();
      } else {
        const { fetch: expoFetch } = await import('expo/fetch');
        const response = await expoFetch(uri);
        if (!response.ok) throw new Error('PDF unavailable');
        const bytes = new Uint8Array(await response.arrayBuffer());
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        base64 = btoa(binary);
      }
      if (!cancelled) setHtml(pdfReaderHtml(base64, latest.current.page));
    })().catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [uri]);
  useEffect(() => { sendPage(); }, [page]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const listener = (event: MessageEvent) => {
      if (event.source === frame.current?.contentWindow && typeof event.data === 'string') receive(event.data);
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, []);
  if (error) return <Text style={{ color: '#E9BC58', padding: 20 }}>Could not open PDF. Close and try again.</Text>;
  if (!html) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color="#E9BC58" /></View>;
  if (Platform.OS === 'web') return React.createElement('iframe', {
    ref: frame, srcDoc: html, title: 'PDF page',
    style: { position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 },
  });
  const WebView = require('react-native-webview').WebView;
  return <WebView ref={native} source={htmlSource} originWhitelist={['*']} onMessage={(event: any) => receive(event.nativeEvent.data)} style={{ flex: 1, backgroundColor: '#24131D' }} />;
}
