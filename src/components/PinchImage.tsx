import { useRef, useState, type PointerEvent } from 'react';

type Point = { x: number; y: number };
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// 두 손가락으로 1~4배 확대, 확대한 상태에서는 한 손가락으로 옮기고, 두 번 누르면 원래대로.
// 토스 WebView는 페이지 확대가 막혀 있어 이미지 안에서만 직접 처리한다
export const PinchImage = ({ src, alt }: { src: string; alt: string }) => {
  const points = useRef(new Map<number, Point>());
  const start = useRef<{ dist: number; scale: number; pan: Point; at: Point } | null>(null);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });

  const begin = () => {
    const [a, b] = [...points.current.values()];
    start.current = a ? { dist: b ? dist(a, b) : 0, scale: view.scale, pan: { x: view.x, y: view.y }, at: a } : null;
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    begin();
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!points.current.has(e.pointerId) || !start.current) return;
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a, b] = [...points.current.values()];
    const { width, height } = e.currentTarget.getBoundingClientRect();
    const s = start.current;
    const scale = b && s.dist ? Math.min(4, Math.max(1, s.scale * dist(a, b) / s.dist)) : view.scale;
    if (scale === 1) return setView({ scale: 1, x: 0, y: 0 });
    const limitX = (scale - 1) * width / 2;
    const limitY = (scale - 1) * height / 2;
    const x = b ? view.x : s.pan.x + a.x - s.at.x;
    const y = b ? view.y : s.pan.y + a.y - s.at.y;
    setView({ scale, x: Math.max(-limitX, Math.min(limitX, x)), y: Math.max(-limitY, Math.min(limitY, y)) });
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    points.current.delete(e.pointerId);
    begin();
  };

  return (
    <div className="pinch-image" style={{ touchAction: view.scale > 1 ? 'none' : 'pan-x pan-y' }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onDoubleClick={() => setView({ scale: 1, x: 0, y: 0 })}>
      <img src={src} alt={alt} draggable={false}
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }} />
    </div>
  );
};
