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
  /** Marley waits at the top of the hill while this is true. */
  paused: boolean;
  /** The scene is loaded and can be shown. */
  onReady: () => Promise<void>;
  /** Easy-read font, from Settings. */
  easyRead: boolean;
  dom?: import('expo/dom').DOMProps;
}

/** Marley's opening, drawn as web content: a web view on iOS and Android, a plain element on web. */
export default function OpeningScene({ top, bottom, onPlay, paused, onReady, easyRead }: OpeningSceneProps) {
  const root = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof openingScene> | null>(null);
  const play = useRef(onPlay);
  const ready = useRef(onReady);
  useEffect(() => {
    play.current = onPlay;
    ready.current = onReady;
  });
  useEffect(() => {
    if (!root.current) return;
    const made = openingScene(root.current, { pics: PICS, top, bottom, paused: true, onPlay: () => void play.current() });
    scene.current = made;
    void ready.current();
    return () => made.stop();
  }, [top, bottom]);
  // Also after top or bottom change, because that makes a new scene.
  useEffect(() => {
    if (!paused) scene.current?.start();
  }, [paused, top, bottom]);
  return (
    <>
      <style>{`html,body{margin:0;height:100%;overflow:hidden;background:#8fbfdc}`}</style>
      <style>{CSS}</style>
      {easyRead ? <style>{EASY_READ}</style> : null}
      <div ref={root} style={{ position: 'fixed', inset: 0 }} />
    </>
  );
}
