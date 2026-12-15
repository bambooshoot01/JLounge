/*
 * 공부방 책상 위 책 (픽셀 그림, SVG 사각형 — 확대해도 칸이 또렷하게 crispEdges). 색은 디자인 토큰.
 * 쉬는 중: 덮인 책 / 공부 중: 펼친 책 + 금색 불빛
 */

export function BookIcon({ open }: { open: boolean }) {
  return (
    <svg className="desk-book" viewBox="0 0 24 20" shapeRendering="crispEdges" aria-hidden="true">
      {open ? <OpenBook /> : <ClosedBook />}
    </svg>
  );
}

function ClosedBook() {
  return (
    <>
      {/* 테두리 */}
      <rect x="3" y="4" width="18" height="15" fill="var(--color-line)" />
      {/* 표지·책등 */}
      <rect x="4" y="5" width="15" height="12" fill="var(--color-cool-fill)" />
      <rect x="4" y="5" width="2" height="12" fill="var(--color-cool)" />
      {/* 제목 칸 */}
      <rect x="9" y="8" width="7" height="3" fill="var(--color-surface)" />
      {/* 종이 옆면·아랫면 */}
      <rect x="19" y="6" width="1" height="12" fill="var(--color-surface)" />
      <rect x="5" y="17" width="15" height="1" fill="var(--color-surface)" />
    </>
  );
}

function OpenBook() {
  const lines = [
    [4, 10, 6],
    [4, 12, 5],
    [4, 14, 6],
    [14, 10, 6],
    [14, 12, 6],
    [14, 14, 4],
  ] as const;
  return (
    <>
      {/* 금색 불빛 */}
      <rect x="11" y="0" width="2" height="3" fill="var(--color-lamp)" />
      <rect x="5" y="2" width="2" height="2" fill="var(--color-lamp)" />
      <rect x="17" y="2" width="2" height="2" fill="var(--color-lamp)" />
      <rect x="1" y="5" width="2" height="1" fill="var(--color-lamp)" />
      <rect x="21" y="5" width="2" height="1" fill="var(--color-lamp)" />
      {/* 아래 표지 (금색) */}
      <rect x="1" y="15" width="22" height="5" fill="var(--color-line)" />
      <rect x="2" y="16" width="20" height="3" fill="var(--color-gold)" />
      {/* 펼친 쪽 두 장과 가운데 책등 */}
      <rect x="2" y="6" width="20" height="11" fill="var(--color-line)" />
      <rect x="3" y="7" width="8" height="9" fill="var(--color-surface)" />
      <rect x="13" y="7" width="8" height="9" fill="var(--color-surface)" />
      {/* 글줄 */}
      {lines.map(([x, y, w]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={w} height="1" fill="var(--color-text-muted)" />
      ))}
    </>
  );
}
