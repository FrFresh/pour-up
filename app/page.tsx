import Link from "next/link";
import Footer from "@/components/Footer";

export default function Home() {
  return (
    <>
      <section className="grid md:min-h-[86vh] md:grid-cols-3">
        {/* Two-thirds cobalt field. Action sits before the artwork on phones. */}
        <div className="flex flex-col justify-between gap-12 bg-cobalt px-5 py-10 md:col-span-2 md:gap-16 md:px-16 md:py-14">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/PourUp-paper.svg"
            alt="Pour Up"
            width={144}
            height={33}
            className="w-[120px] md:w-[144px]"
          />

          <h1 className="pu-display text-paper">
            Less paperwork.
            <br />
            More pour.
          </h1>

          <div className="max-w-[34rem]">
            <p className="text-paper">
              Pour Up reads the City of Atlanta and Georgia Department of
              Revenue pages and itemizes every step, document and fee for your
              liquor license — with a link and a verbatim quote behind each
              line.
            </p>
            <Link
              href="/checklist"
              className="pu-button pu-action mt-8 border-paper bg-paper text-cobalt hover:bg-paper hover:text-cobalt"
            >
              Build my checklist
            </Link>
            <p className="mt-6 max-w-[30rem] text-paper">
              Five questions, then a step-by-step list with the city&apos;s own
              sources. You file with the city when you&apos;re ready.
            </p>
          </div>
        </div>

        {/* One-third graphic panel: the U pattern, cropped and bleeding. */}
        <div
          aria-hidden
          className="min-h-[300px] bg-ink bg-cover bg-center md:min-h-0"
          style={{ backgroundImage: "url(/brand/Pattern.svg)" }}
        />
      </section>

      {/* Below the fold: one concrete thing a check caught. */}
      <section className="mx-auto w-full max-w-[40rem] px-5 py-16 md:px-8 md:py-20">
        <p className="pu-action text-slate">From a real check</p>
        <h2 className="pu-editorial mt-4">
          Two city pages, two different sets of hours.
        </h2>
        <p className="mt-5 text-slate">
          Running a new restaurant license for an address on Howell Mill Rd on
          12 December 2026, Pour Up found the Atlanta Police Department
          publishing different counter hours for the same unit on two of its own
          pages. Both are quoted below exactly as they appear.
        </p>

        <div className="mt-8 rounded-[var(--panel-radius)] bg-peach px-5 py-6 md:px-6">
          <h3 className="pu-label text-ink">Needs review — confirm before you drive out there</h3>
          <dl className="mt-4">
            <div className="border-t border-ink/20 py-3">
              <dt className="pu-action text-ink">
                atlantapd.org/business/license-and-permits-unit
              </dt>
              <dd className="mt-1 text-ink">
                Walk-in: Monday thru Thursday 9:00 am – 2:30 pm
              </dd>
            </div>
            <div className="border-t border-ink/20 py-3">
              <dt className="pu-action text-ink">
                atlantapd.org/business/adult-entertainment-permits
              </dt>
              <dd className="mt-1 text-ink">Monday–Friday, 9:00am–2:30pm</dd>
            </div>
          </dl>
          <p className="mt-2 text-[0.9375rem] text-ink">
            Pour Up does not pick a winner. It shows you both and tells you to
            call the unit.
          </p>
        </div>

        <p className="pu-support mt-6">
          One example from one run. Pour Up reports only what a retrieved
          official page states, and withholds any fee or date it cannot match to
          a quote.
        </p>

        <div className="mt-12 border-t border-rule/50 pt-8">
          <Link href="/checklist" className="pu-button pu-action">
            Build my checklist
          </Link>
          <p className="pu-support mt-4">
            Preparation only. You still file the application with the city
            yourself.
          </p>
        </div>
      </section>

      <Footer />
    </>
  );
}
