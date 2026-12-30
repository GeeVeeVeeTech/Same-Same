'use dom';

import { useEffect, useRef } from 'react';

import { EASY_READ } from './fonts';
import { PICS } from './pics';
import { CSS, openingScene } from './scene';

interface OpeningSceneProps {
  /** Space to leave for a notch and a home bar, in dp. */
  top: number;
  bottom: number;
  onPlay: () => Promise<void>;
  /** Easy-read font, from Settings. */
  easyRead: boolean;
  dom?: import('expo/dom').DOMProps;
}

/** Marley's opening, drawn as web content: a web view on iOS and Android, a plain element on web. */
export default function OpeningScene({ top, bottom, onPlay, easyRead }: OpeningSceneProps) {
  const root = useRef<HTMLDivElement>(null);
  const play = useRef(onPlay);
  useEffect(() => {
    play.current = onPlay;
  });
  useEffect(() => {
    if (!root.current) return;
    const scene = openingScene(root.current, { pics: PICS, top, bottom, onPlay: () => void play.current() });
    return () => scene.stop();
  }, [top, bottom]);
  return (
    <>
      <style>{`html,body{margin:0;height:100%;overflow:hidden;background:#8fbfdc}`}</style>
      <style>{CSS}</style>
      {easyRead ? <style>{EASY_READ}</style> : null}
      <div ref={root} style={{ position: 'fixed', inset: 0 }} />
    </>
  );
}
