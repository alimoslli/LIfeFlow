import { afterAll, describe, expect, it } from "vitest";
import { lifeSlot } from "@/lib/life";
import { lifeSlotFor } from "@/server/services/life-slot";
import { withUser } from "@/server/db/with-user";
import { courses, employers } from "@/server/db/schema";
import { closeDb } from "@/server/db/client";
import { makeUser } from "../helpers";

afterAll(closeDb);

describe("the dock's life place", () => {
  it("is decided by real records first, then the saved week, else none", () => {
    expect(lifeSlot({ school: true, work: true }, "working")).toBe("school");
    expect(lifeSlot({ school: false, work: true }, "student")).toBe("work");
    expect(lifeSlot({ school: false, work: false }, "student")).toBe("school");
    expect(lifeSlot({ school: false, work: false }, "both")).toBe("school");
    expect(lifeSlot({ school: false, work: false }, "working")).toBe("work");
    expect(lifeSlot({ school: false, work: false }, "life")).toBeNull();
    expect(lifeSlot({ school: false, work: false }, undefined)).toBeNull();
  });

  it("reads courses and jobs from the person's own rows only", async () => {
    const { user: ua } = await makeUser();
    const a = ua.id;
    const { user: ub } = await makeUser();
    const b = ub.id;
    expect(await withUser(a, (s) => lifeSlotFor(s, undefined))).toBeNull();
    await withUser(b, (s) => s.tx.insert(courses).values({ userId: b, name: "BIO 110" }));
    expect(await withUser(a, (s) => lifeSlotFor(s, undefined))).toBeNull();
    await withUser(a, (s) => s.tx.insert(employers).values({ userId: a, name: "Cafe" }));
    expect(await withUser(a, (s) => lifeSlotFor(s, undefined))).toBe("work");
    expect(await withUser(b, (s) => lifeSlotFor(s, "working"))).toBe("school");
    await withUser(a, (s) => s.tx.insert(courses).values({ userId: a, name: "MATH 1" }));
    expect(await withUser(a, (s) => lifeSlotFor(s, undefined))).toBe("school");
  });
});
