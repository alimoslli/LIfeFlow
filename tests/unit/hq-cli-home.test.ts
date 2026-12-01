import { describe, expect, it } from "vitest";
import { buildRequest, parseArgs } from "../../scripts/hq";

const ID = "4b0c4c4e-8a1d-4c55-9d1f-0d6f3c1e2a7b";

describe("hq cli: Home's goal and Duet's notes", () => {
  it("goal set sends the words, the target, where it stands now and the next step", () => {
    const r = buildRequest(
      "goal set",
      parseArgs(["goal", "set", "10 students using it every day", "--target", "10", "--now", "4", "--next", "Invites go out Thursday"]),
    );
    expect(r).toEqual({
      method: "POST",
      path: "/api/hq/report",
      body: { type: "goal", action: "set", title: "10 students using it every day", target: 10, done: 4, nextStep: "Invites go out Thursday" },
    });
  });
  it("goal set starts at 0 and needs words and a whole target", () => {
    expect(buildRequest("goal set", parseArgs(["goal", "set", "Ship it", "--target", "3"])).body).toMatchObject({ done: 0, target: 3 });
    expect(() => buildRequest("goal set", parseArgs(["goal", "set", "--target", "3"]))).toThrow(/Usage/);
    expect(() => buildRequest("goal set", parseArgs(["goal", "set", "Ship it"]))).toThrow(/--target/);
    expect(() => buildRequest("goal set", parseArgs(["goal", "set", "Ship it", "--target", "2.5"]))).toThrow(/whole number/);
  });
  it("goal clear removes it", () => {
    expect(buildRequest("goal clear", parseArgs(["goal", "clear"])).body).toEqual({ type: "goal", action: "clear" });
  });
  it("note add needs his words, a source and a state; note done needs an id", () => {
    expect(buildRequest("note add", parseArgs(["note", "add", "--said", "Show sign-ups on Home", "--source", "ali", "--status", "passed"])).body).toEqual({
      type: "note",
      action: "add",
      said: "Show sign-ups on Home",
      source: "ali",
      status: "passed",
    });
    expect(() => buildRequest("note add", parseArgs(["note", "add", "--said", "x", "--source", "bob", "--status", "passed"]))).toThrow(/ali or duet/);
    expect(() => buildRequest("note add", parseArgs(["note", "add", "--said", "x", "--source", "ali", "--status", "done"]))).toThrow(
      /passed, built or waiting/,
    );
    expect(buildRequest("note done", parseArgs(["note", "done", ID])).body).toEqual({ type: "note", action: "done", id: ID });
    expect(() => buildRequest("note done", parseArgs(["note", "done", "nope"]))).toThrow(/Usage/);
  });
});
