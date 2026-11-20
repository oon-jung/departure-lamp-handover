import Link from 'next/link';

export function HomePreview() {
  return (
    <div className="relative flex min-h-72 flex-col justify-end rounded-card border border-line bg-soft p-5">
      <Link
        href="/simulate"
        aria-label="미리보기 확대"
        className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-card border border-line bg-surface text-lg"
      >
        ⤢
      </Link>
      <p className="font-semibold">기다리고 있어요.</p>
      <p className="text-sm text-muted">램프를 연결하면 실제 상태를 확인할 수 있어요.</p>
    </div>
  );
}
