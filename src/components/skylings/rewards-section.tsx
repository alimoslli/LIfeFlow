import { RewardsDemo } from "@/components/skylings/rewards-demo";

/**
 * One compact block: the five skylings by name, one of them speaking, its cloud with the locked things faint, and two demo
 * buttons. Demo only: nothing is saved and no server is called. It flows in as it scrolls into view (content is readable
 * without it).
 */
export function RewardsSection({ signupHref }: { signupHref: string }) {
  return (
    <section id="skylings" className="relative scroll-mt-4 overflow-hidden bg-gradient-to-b from-night-4 via-night-3 to-night-2 px-5 py-12 sm:px-8 lg:py-16">
      <div className="mx-auto max-w-3xl">
        <RewardsDemo signupHref={signupHref} />
      </div>
    </section>
  );
}
