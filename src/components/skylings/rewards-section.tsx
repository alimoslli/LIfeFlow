import { COMPANIONS, ownsNight } from "@/lib/companions";
import { SkylingSprite } from "@/components/skylings/sprite";
import { SkyLink } from "@/components/skylings/sky-button";
import { Accent, Reveal, ScrollStory, StoryStep } from "@/components/story/scroll-story";
import { Ladder, RealStar, RewardStage, STAR_ITEMS, SUN_ITEMS, type RewardData } from "@/components/skylings/rewards-parts";

const h2 = "font-display text-[2.375rem] leading-[1.1] font-medium tracking-[-0.035em] text-balance text-white sm:text-[3.5rem]";
const h3 = "font-display text-[1.75rem] leading-tight font-medium tracking-[-0.02em] text-white sm:text-[2.25rem]";
const p = "mt-4 max-w-[44ch] text-[1.0625rem] leading-relaxed text-white/80";
const d = (x: RewardData) => x as unknown as Record<string, unknown>;

/**
 * Prototype (owner, 2026-12-09): the five skylings, small, then how the app rewards you, told as you scroll. Replaces the
 * "Meet the skylings" cards. Words are true to services/sky-home.ts: stars for what ends or gets ticked, suns for goals and
 * milestones, and the things they unlock on the skyling's cloud. No points, streaks or money.
 */
export function RewardsSection({ signupHref }: { signupHref: string }) {
  return (
    <section id="skylings" className="relative scroll-mt-4 bg-gradient-to-b from-night-4 via-night-3 to-night-2 px-5 pt-20 pb-10 sm:px-8 lg:pt-28">
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <h2 className={h2}>
            One skyling, <Accent>five moods</Accent> of the sky.
          </h2>
          <p className={p}>It changes with the time where you are. Pick the one you like, and give it a name.</p>
        </Reveal>
        <ul className="mt-9 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {COMPANIONS.map((c, i) => (
            <Reveal as="li" key={c.key} delay={i * 70} className="flex items-center gap-3.5 rounded-3xl bg-white/[0.06] p-3 pr-4 ring-1 ring-white/12 backdrop-blur-md lg:flex-col lg:items-start lg:gap-2 lg:p-4">
              <SkylingSprite companion={c.key} night={ownsNight(c.key)} className="h-16 w-16 shrink-0 lg:h-20 lg:w-20" />
              <span className="min-w-0">
                <span className="flex items-baseline gap-2">
                  <span className="font-display text-[1.375rem] leading-none font-medium text-white">{c.name}</span>
                  <span className="text-[0.6875rem] font-semibold tracking-[0.1em] text-[#ffdc84] uppercase">{c.moment}</span>
                </span>
                <span className="mt-1 block text-[0.875rem] leading-snug text-white/75">{c.line}</span>
              </span>
            </Reveal>
          ))}
        </ul>

        <div className="mt-24 lg:mt-32">
          <Reveal>
            <h2 className={h2}>
              Get things done. Your skyling <Accent>says thanks.</Accent>
            </h2>
            <p className={p}>Finish something real and you earn a star or a sun. Scroll to watch your skyling&apos;s cloud fill up.</p>
          </Reveal>
        </div>

        <ScrollStory className="mt-6" stage={<RewardStage />}>
          <StoryStep index={0} data={d({ stars: 0, suns: 0, skyling: "ray" })}>
            <h3 className={h3}>
              A class ends. <Accent>A star.</Accent>
            </h3>
            <p className={p}>When a class, shift or plan you had comes to an end, your skyling hands you a star the next time you open Today.</p>
            <div className="mt-5 flex gap-3">
              <RealStar look={0} />
              <RealStar look={3} face="wink" />
              <RealStar look={2} face="hearts" />
            </div>
          </StoryStep>
          <StoryStep index={1} data={d({ stars: 5, suns: 0, skyling: "goldie" })}>
            <h3 className={h3}>
              Tick a to-do. <Accent>Another star.</Accent>
            </h3>
            <p className={p}>Tick off a to-do or an assignment and that is a star too. Untick it and the star goes back.</p>
            <p className="mt-3 text-[0.9375rem] text-[#ffdc84]">5 stars: the first star lights.</p>
          </StoryStep>
          <StoryStep index={2} data={d({ stars: 120, suns: 0, skyling: "star" })}>
            <h3 className={h3}>
              Stars become <Accent>things on your cloud.</Accent>
            </h3>
            <p className={p}>Every skyling has its own little cloud. The more stars you earn, the more it has.</p>
            <Ladder items={STAR_ITEMS} unit="star" />
          </StoryStep>
          <StoryStep index={3} data={d({ stars: 400, suns: 1, skyling: "moon" })}>
            <h3 className={h3}>
              A goal reached. <Accent>A sun.</Accent>
            </h3>
            <p className={p}>Suns are rare. You earn one when you reach a goal, or when something big really happens in your life.</p>
          </StoryStep>
          <StoryStep index={4} data={d({ stars: 400, suns: 15, skyling: "dawn" })}>
            <h3 className={h3}>
              Suns build the <Accent>big stuff.</Accent>
            </h3>
            <Ladder items={SUN_ITEMS} unit="sun" />
            <div className="mt-7">
              <SkyLink href={signupHref} skyling="dawn" cheer>
                Pick yours
              </SkyLink>
            </div>
          </StoryStep>
        </ScrollStory>
      </div>
    </section>
  );
}
