import { useEffect, useState } from 'react';
import { seekVideo, waitForVideoMetadata } from '../../utils/videoMedia';

export type Thumbnail = { time: number; src: string };

const cache = new Map<string, Thumbnail[]>();

/** Small frames spread across a clip for the timeline filmstrip. Made once per clip, in the background. */
export function useVideoThumbnails(url: string | undefined, duration: number, count = 14) {
  const key = url && duration ? `${url}|${count}` : '';
  const [thumbs, setThumbs] = useState<Thumbnail[]>(() => cache.get(key) ?? []);
  useEffect(() => {
    if (!url || !duration) { setThumbs([]); return; }
    const cached = cache.get(key);
    if (cached) { setThumbs(cached); return; }
    setThumbs([]);
    const controller = new AbortController();
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = url;
    const canvas = document.createElement('canvas');
    const made: Thumbnail[] = [];
    void (async () => {
      try {
        await waitForVideoMetadata(video, controller.signal);
        const ratio = (video.videoWidth || 16) / (video.videoHeight || 9);
        canvas.height = 72; canvas.width = Math.round(72 * ratio);
        const context = canvas.getContext('2d');
        if (!context) return;
        for (let index = 0; index < count; index += 1) {
          const time = Math.min(duration - 0.05, (index + 0.5) * duration / count);
          await seekVideo(video, Math.max(0, time), controller.signal);
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          made.push({ time, src: canvas.toDataURL('image/jpeg', 0.6) });
          if (!controller.signal.aborted) setThumbs(made.slice());
        }
        cache.set(key, made);
      } catch {
        // The filmstrip is decoration; the editor works without it.
      } finally {
        video.removeAttribute('src'); video.load();
      }
    })();
    return () => controller.abort();
  }, [count, duration, key, url]);
  return thumbs;
}
