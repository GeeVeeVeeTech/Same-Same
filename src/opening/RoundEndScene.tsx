'use dom';

import { useEffect, useRef } from 'react';

import { EASY_READ } from './fonts';
import { PICS } from './pics';
import { roundScene } from './roundScene';
import { CSS } from './scene';

interface RoundEndSceneProps {
  say: 'congrats' | 'niceTry';
  /** Space to leave for a notch and a home bar, in dp. */
  top: number;
  bottom: number;
  onDone: () => Promise<void>;
  /** Easy-read font, from Settings. */
  easyRead: boolean;
  dom?: import('expo/dom').DOMProps;
}

/** Marley signing at the end of a round, drawn as web content like the opening. */
export default function RoundEndScene({ say, top, bottom, onDone, easyRead }: RoundEndSceneProps) {
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (!root.current) return;
    const scene = roundScene(root.current, { pics: PICS, say, top, bottom, onDone: () => void done.current() });
    return () => scene.stop();
  }, [say, top, bottom]);
  return (
    <>
      <style>{`html,body{margin:0;height:100%;overflow:hidden;background:#8fbfdc}`}</style>
      <style>{CSS}</style>
      {easyRead ? <style>{EASY_READ}</style> : null}
      <div ref={root} style={{ position: 'fixed', inset: 0 }} />
    </>
  );
}
