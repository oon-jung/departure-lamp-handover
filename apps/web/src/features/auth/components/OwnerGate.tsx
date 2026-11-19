import Link from 'next/link';

export function OwnerGate() {
  return (
    <section className="rounded-card border border-line bg-surface p-6">
      <h2 className="text-lg font-semibold">소유자 인증</h2>
      <p className="mt-2 text-sm text-muted">
        실물 램프 전송은 소유자만 할 수 있어요. 방문자는 가상 램프로 체험할 수 있어요
      </p>
      <Link
        href="/simulate"
        className="mt-4 inline-flex min-h-[44px] items-center text-sm font-semibold text-accent underline"
      >
        미리보기로
      </Link>
    </section>
  );
}
