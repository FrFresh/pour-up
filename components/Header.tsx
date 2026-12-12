import Link from "next/link";

export default function Header() {
  return (
    <header className="border-b border-rule/50">
      <div className="mx-auto flex max-w-[40rem] flex-wrap items-baseline justify-between gap-x-6 gap-y-2 px-5 py-6 md:px-8">
        <Link href="/" aria-label="Pour Up home" className="inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/PourUp-ink.svg"
            alt="Pour Up"
            width={144}
            height={33}
            className="w-[120px] md:w-[144px]"
          />
        </Link>
        <p className="pu-support">Liquor license application support</p>
      </div>
    </header>
  );
}
