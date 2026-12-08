import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/** Documento HTML de la versión web: la hace instalable como app (PWA) en iPhone y Android. */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, user-scalable=no" />
        <title>Trackify</title>
        <meta name="description" content="Tus gastos, solos o en familia." />
        <link rel="manifest" href="/app/manifest.json" />
        <link rel="apple-touch-icon" href="/app/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Trackify" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="theme-color" content="#0F1215" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: 'html,body{position:fixed;top:0;right:0;bottom:0;left:0;width:100%;height:100%;margin:0;padding:0;overflow:hidden;overscroll-behavior:none;background:#0F1215;-webkit-text-size-adjust:100%;touch-action:manipulation}#root{position:absolute;top:0;right:0;bottom:0;left:0;display:flex;overflow:hidden;background:#0F1215}*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}' }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
