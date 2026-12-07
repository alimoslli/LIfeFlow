import { NextResponse } from "next/server";
import { todayIn } from "@/lib/dates";
import { getSessionUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { series } from "@/server/db/series";
import { withUser } from "@/server/db/with-user";
import { errorResponse, HttpError } from "@/server/http";
import { listAccounts } from "@/server/services/finance/accounts";
import { listCategories } from "@/server/services/finance/categories";
import { listCourses } from "@/server/services/school";
import { listEmployers } from "@/server/services/work";

export const dynamic = "force-dynamic";

/**
 * What the add sheets need: jobs for shifts, accounts for spending, and (with `?full=1`, the top bar's add sheet) the classes for
 * events and assignments and the categories for a transaction. Under the Money lock no account or category is sent at all.
 */
export async function GET(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    const full = new URL(req.url).searchParams.get("full") === "1";
    const locked = await moneyLocked(user);
    const d = await withUser(user.id, async (s) => {
      const [employers, accounts, courses, categories] = await series(
        () => listEmployers(s),
        () => (locked ? Promise.resolve([]) : listAccounts(s)),
        () => (full ? listCourses(s) : Promise.resolve([])),
        () => (full && !locked ? listCategories(s) : Promise.resolve([])),
      );
      return {
        today: todayIn(user.timezone),
        locked,
        employers: employers.map((e) => ({ id: e.id, name: e.name })),
        accounts: accounts.filter((a) => a.type !== "investment" && a.type !== "loan").map((a) => ({ id: a.id, name: a.name, type: a.type })),
        // money goals may track any account, including an investment one
        allAccounts: accounts.map((a) => ({ id: a.id, name: a.name })),
        courses: courses.map((c) => ({ id: c.id, name: c.name, code: c.code })),
        categories: categories.map((c) => ({ id: c.id, name: c.name, parentId: c.parentId })),
      };
    });
    return NextResponse.json(d);
  } catch (e) {
    return errorResponse(e);
  }
}
