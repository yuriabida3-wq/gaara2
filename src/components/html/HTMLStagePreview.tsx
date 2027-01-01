import { useEffect, useMemo, useRef } from 'react';
import type { AspectRatio } from '../../types/episode.ts';

interface HTMLStagePreviewProps {
  html: string;
  currentTime: number;
  aspect: AspectRatio;
  durations?: number[];
  onMetaUpdate?: (meta: { total: number; scenesCount: number }) => void;
}

const BRIDGE_SCRIPT = `<script>
(function(){
  if (window.__tpBridgeInstalled) return;
  window.__tpBridgeInstalled = true;
  function sendMeta() {
    try {
      parent.postMessage({
        type: 'TP_META',
        total: Number(window.TOTAL) || 0,
        scenesCount: Array.isArray(window.SCENES) ? window.SCENES.length : 0
      }, '*');
    } catch {}
  }
  window.addEventListener('message', function(e) {
    var d = e && e.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'TP_SEEK') {
      if (typeof window.seek === 'function') {
        try { window.seek(Number(d.t) || 0); } catch {}
      }
    } else if (d.type === 'TP_TIMELINE') {
      if (Array.isArray(d.durations) && typeof window.setTimeline === 'function') {
        try { window.setTimeline(d.durations); } catch {}
      }
      if (typeof window.seek === 'function') {
        try { window.seek(Number(d.t) || 0); } catch {}
      }
      sendMeta();
    }
  });
  if (document.readyState === 'complete') {
    setTimeout(sendMeta, 30);
  } else {
    window.addEventListener('load', function(){ setTimeout(sendMeta, 30); });
  }
})();
</script>`;

function injectBridge(rawHtml: string): string {
  const html = String(rawHtml || '');
  if (!html) return '';
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${BRIDGE_SCRIPT}</body>`);
  }
  if (/<\/html>/i.test(html)) {
    return html.replace(/<\/html>/i, `${BRIDGE_SCRIPT}</html>`);
  }
  return `${html}\n${BRIDGE_SCRIPT}`;
}

export function HTMLStagePreview({
  html,
  currentTime,
  aspect,
  durations,
  onMetaUpdate,
}: HTMLStagePreviewProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const lastDurationsSigRef = useRef<string>('');

  const srcDoc = useMemo(() => injectBridge(html), [html]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (!iframeRef.current || ev.source !== iframeRef.current.contentWindow) return;
      const d = ev.data;
      if (d && d.type === 'TP_META' && onMetaUpdate) {
        onMetaUpdate({
          total: Number(d.total) || 0,
          scenesCount: Number(d.scenesCount) || 0,
        });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onMetaUpdate]);

  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const sig = Array.isArray(durations) ? durations.join(',') : '';
    if (sig && sig !== lastDurationsSigRef.current) {
      lastDurationsSigRef.current = sig;
      win.postMessage({ type: 'TP_TIMELINE', durations, t: currentTime }, '*');
    } else {
      win.postMessage({ type: 'TP_SEEK', t: currentTime }, '*');
    }
  }, [currentTime, durations, srcDoc]);

  const handleLoad = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    if (Array.isArray(durations) && durations.length) {
      lastDurationsSigRef.current = durations.join(',');
      win.postMessage({ type: 'TP_TIMELINE', durations, t: currentTime }, '*');
    } else {
      win.postMessage({ type: 'TP_SEEK', t: currentTime }, '*');
    }
  };

  const isVertical = aspect === '9:16';

  return (
    <div className="w-full h-full flex items-center justify-center">
      <div
        className={`relative bg-[#05070B] border border-[#243045] rounded-xl overflow-hidden shadow-2xl ${
          isVertical ? 'w-[280px] sm:w-[300px] max-w-full aspect-[9/16]' : 'w-full max-w-[900px] aspect-[16/9]'
        }`}
      >
        <iframe
          ref={iframeRef}
          title="HTML Reel Deterministic Stage"
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          onLoad={handleLoad}
          className="w-full h-full border-0 block"
        />
      </div>
    </div>
  );
}
