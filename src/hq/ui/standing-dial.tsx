import { STANDING } from "@/server/hq/wording";

/** A standing yes as the desk shows it: plain data from HQ's records (dates as ISO strings). */
export type StandingView = {
  id: string;
  kind: keyof typeof STANDING.kinds;
  what: string;
  maxUses: number | null;
  maxCents: number | null;
  uses: number;
  centsUsed: number;
  expiresAt: string;
  state: "active" | "used_up" | "expired" | "ended";
  /** Whole days left, rounded up, for the change form. */
  daysLeft: number;
};

const dollars = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: cents % 100 ? 2 : 0 })}`;

/**
 * The head's standing yeses on their desk (Track 1 step 6; IDEAS-APPROVED.md idea 1): each one as a small dial (how much
 * of it is used), its kind and his words, uses, and when it ends, with "Change it" and "End it" one tap deeper; then
 * "Give a standing yes". The never-list and every limit are checked by the server, never here.
 */
export function StandingDial({
  role,
  yeses,
  endsOn,
  grantAction,
  editAction,
  endAction,
}: {
  role: string;
  yeses: StandingView[];
  endsOn: (iso: string) => string;
  grantAction: (fd: FormData) => Promise<void>;
  editAction: (fd: FormData) => Promise<void>;
  endAction: (fd: FormData) => Promise<void>;
}) {
  return (
    <section className="hq-standing" aria-labelledby="person-standing" data-testid="standing">
      <h3 id="person-standing" className="hq-h2">
        {STANDING.heading}
      </h3>
      {yeses.length === 0 ? (
        <p className="hq-small">{STANDING.none}</p>
      ) : (
        <ul className="hq-standing-list">
          {yeses.map((y) => (
            <li key={y.id} className="hq-standing-item" data-testid="standing-yes" data-state={y.state}>
              <Dial y={y} />
              <div className="min-w-0 flex-1">
                <p className="hq-body font-medium">{y.what}</p>
                <p className="hq-small">
                  {STANDING.kinds[y.kind]} · {STANDING.used(y.uses, y.maxUses)}
                  {y.maxCents != null && ` · ${STANDING.spent(dollars(y.centsUsed), dollars(y.maxCents))}`}
                </p>
                <p className="hq-small" data-testid="standing-ends">
                  {y.state === "expired" ? STANDING.expired : y.state === "used_up" ? STANDING.usedUp : STANDING.endsOn(endsOn(y.expiresAt))}
                </p>
                <details className="hq-standing-more">
                  <summary className="hq-small font-medium">{STANDING.change}</summary>
                  <form action={editAction} className="hq-standing-form">
                    <input type="hidden" name="id" value={y.id} />
                    <input type="hidden" name="role" value={role} />
                    <Fields what={y.what} uses={y.maxUses} dollars={y.maxCents == null ? null : Math.ceil(y.maxCents / 100)} days={y.daysLeft} id={y.id} />
                    <button className="hq-btn-main">{STANDING.save}</button>
                  </form>
                </details>
              </div>
              <form action={endAction}>
                <input type="hidden" name="id" value={y.id} />
                <input type="hidden" name="role" value={role} />
                <button className="hq-btn-ghost" data-testid="standing-end">
                  {STANDING.end}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <details className="hq-standing-more" data-testid="standing-give">
        <summary className="hq-small font-medium">{STANDING.give}</summary>
        <form action={grantAction} className="hq-standing-form">
          <input type="hidden" name="role" value={role} />
          <label className="hq-field">
            <span className="hq-small">{STANDING.fields.kind}</span>
            <select name="kind" className="hq-input" defaultValue="other">
              {(Object.keys(STANDING.kinds) as (keyof typeof STANDING.kinds)[]).map((k) => (
                <option key={k} value={k}>
                  {STANDING.kinds[k]}
                </option>
              ))}
            </select>
          </label>
          <Fields what="" uses={5} dollars={null} days={14} id="new" />
          <button className="hq-btn-main" data-testid="standing-save">
            {STANDING.save}
          </button>
        </form>
      </details>
    </section>
  );
}

function Fields({ what, uses, dollars, days, id }: { what: string; uses: number | null; dollars: number | null; days: number; id: string }) {
  return (
    <>
      <label className="hq-field">
        <span className="hq-small">{STANDING.fields.what}</span>
        <input name="what" className="hq-input" defaultValue={what} placeholder={STANDING.fields.whatHint} maxLength={80} required />
      </label>
      <div className="hq-standing-row">
        <label className="hq-field">
          <span className="hq-small">{STANDING.fields.uses}</span>
          <input name="uses" className="hq-input" inputMode="numeric" defaultValue={uses ?? ""} id={`uses-${id}`} />
        </label>
        <label className="hq-field">
          <span className="hq-small">{STANDING.fields.dollars}</span>
          <input name="dollars" className="hq-input" inputMode="numeric" defaultValue={dollars ?? ""} id={`dollars-${id}`} />
        </label>
        <label className="hq-field">
          <span className="hq-small">{STANDING.fields.days}</span>
          <input name="days" className="hq-input" inputMode="numeric" defaultValue={days} id={`days-${id}`} />
        </label>
      </div>
    </>
  );
}

/** The dial: how much of the yes is used (by count, or by dollars when it has no count). Drawn in CSS, still. */
function Dial({ y }: { y: StandingView }) {
  const share = y.state !== "active" ? 1 : y.maxUses != null ? Math.min(y.uses / y.maxUses, 1) : y.maxCents ? Math.min(y.centsUsed / y.maxCents, 1) : 0;
  const label = y.maxUses != null ? `${y.uses}/${y.maxUses}` : String(y.uses);
  return (
    <span className="hq-dial" style={{ ["--p" as string]: `${Math.round(share * 100)}%` }} aria-hidden data-done={y.state !== "active" ? "" : undefined}>
      <span>{label}</span>
    </span>
  );
}
