import { RewardsDemo } from "@/components/skylings/rewards-demo";
import { Accent } from "@/components/story/scroll-story";

/**
 * Prototype v2 (owner, 2026-12-09: "something we just scroll past"): one compact block, the five skylings by name, one of them
 * speaking, its cloud with most things still locked, and two demo buttons. Demo only: nothing is saved and no server is called.
 */
export function RewardsSection({ signupHref }: { signupHref: string }) {
  return (
    <section id="skylings" className="relative scroll-mt-4 bg-gradient-to-b from-night-4 via-night-3 to-night-2 px-5 py-14 sm:px-8 lg:py-20">
      <div className="mx-auto max-w-3xl">
        <h2 className="font-display text-center text-[2.5rem] leading-[1.05] font-medium tracking-[-0.035em] text-balance text-white sm:text-[3.5rem]">
          Every thing you finish <Accent>lights up your sky.</Accent>
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-center text-[1.0625rem] text-balance text-white/80">
          Tick a to-do, get a star. Reach a goal, earn a sun. Watch your skyling&apos;s cloud grow.
        </p>
        <RewardsDemo signupHref={signupHref} />
      </div>
    </section>
  );
}
