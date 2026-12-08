"use client";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { createGoalAction } from "../finances/actions";
import { createMilestoneAction } from "../milestones/actions";
import { createPersonalGoalAction } from "./actions";
import { PURPOSE } from "./purpose";

/** The forms the add sheet shows for a goal and a milestone (owner, 2026-12-06: Goals has no "+ Goal" button of its own). */
const MILESTONE_KINDS = [
  ["school", "School"],
  ["work", "Work"],
  ["money", "Money"],
  ["health", "Health"],
  ["travel", "Travel"],
  ["family", "Family"],
  ["personal", "Personal"],
] as const;

export function PersonalGoalForm({ onSuccess }: { onSuccess: () => void }) {
  return (
    <ActionForm action={createPersonalGoalAction} onSuccess={onSuccess} className="gap-3">
      <Field label="Goal" htmlFor="pg-title">
        <Input id="pg-title" name="title" required placeholder="Read 12 books" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Number (optional)" htmlFor="pg-target">
          <Input id="pg-target" name="target" inputMode="numeric" placeholder="12" />
        </Field>
        <Field label="Of what" htmlFor="pg-unit">
          <Input id="pg-unit" name="unit" placeholder="books" />
        </Field>
      </div>
      <Field label="By (optional)" htmlFor="pg-date">
        <Input id="pg-date" name="targetDate" type="date" />
      </Field>
      <SubmitButton className="self-end">Add goal</SubmitButton>
    </ActionForm>
  );
}

export function MoneyGoalForm({ accounts, onSuccess }: { accounts: { id: string; name: string }[]; onSuccess: () => void }) {
  return (
    <ActionForm action={createGoalAction} onSuccess={onSuccess}>
      <Field label="What's it for?" htmlFor="g-p">
        <Select id="g-p" name="purpose" defaultValue="emergency">
          {Object.entries(PURPOSE).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Name" htmlFor="g-name">
        <Input id="g-name" name="name" required maxLength={120} placeholder="Japan trip" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Target ($)" htmlFor="g-t">
          <Input id="g-t" name="target" inputMode="decimal" required placeholder="3000" />
        </Field>
        <Field label="Saved so far ($)" htmlFor="g-s">
          <Input id="g-s" name="saved" inputMode="decimal" placeholder="0" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Target date" htmlFor="g-d">
          <Input id="g-d" name="targetDate" type="date" />
        </Field>
        <Field label="Monthly plan ($)" htmlFor="g-m">
          <Input id="g-m" name="monthly" inputMode="decimal" placeholder="150" />
        </Field>
      </div>
      <Field label="Track an account balance (optional)" htmlFor="g-a">
        <Select id="g-a" name="accountId" defaultValue="">
          <option value="">Don&apos;t link</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
      </Field>
      <SubmitButton className="self-end">Create goal</SubmitButton>
    </ActionForm>
  );
}

export function MilestoneForm({ onSuccess }: { onSuccess: () => void }) {
  return (
    <ActionForm action={createMilestoneAction} onSuccess={onSuccess} cheer={{ size: "big", label: "Milestone!" }}>
      <Field label="What happened" htmlFor="ms-title">
        <Input id="ms-title" name="title" required maxLength={200} placeholder="Graduated from high school" />
      </Field>
      <div className="flex gap-3">
        <Field label="When" htmlFor="ms-when" className="flex-1">
          <Input id="ms-when" name="when" maxLength={40} placeholder="2022 or May 2022" />
        </Field>
        <Field label="Kind" htmlFor="ms-cat" className="flex-1">
          <Select id="ms-cat" name="category" defaultValue="personal">
            {MILESTONE_KINDS.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <SubmitButton>Add milestone</SubmitButton>
    </ActionForm>
  );
}
