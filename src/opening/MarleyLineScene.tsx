'use dom';

import { useEffect, useRef } from 'react';

import { lineScene } from './lineScene';
import { LINES } from './lines';
import { PICS } from './pics';

interface MarleyLineSceneProps {
  line: keyof typeof LINES;
  onDone: () => Promise<void>;
  dom?: import('expo/dom').DOMProps;
}

/** Marley signing one line, drawn as web content on a clear background. Use MarleyLine, which wraps this. */
export default function MarleyLineScene({ line, onDone }: MarleyLineSceneProps) {
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (!root.current) return;
    const scene = lineScene(root.current, { pics: PICS, motion: LINES[line].motion, onDone: () => void done.current() });
    return () => scene.stop();
  }, [line]);
  return <div ref={root} style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: 'transparent' }} />;
}
