"use client";
import { useRouter } from "next/navigation";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { LAYER } from "@/server/hq/wording";
import type { OpenQuestion } from "@/server/services/hq-layer";
import { iconOf, titleOf } from "./people";
import { setReply } from "./reply";
import { headOf } from "./roster";

/**
 * The questions his team asked and he hasn't answered, under the decision card (LAYER.md): who asked, the question in
 * their words and a Reply button. Reply picks that head and answers that message: in the room the Type / Talk bar opens
 * replying to it (and pre-picks the head); a question asked on a head's private line opens that sheet the same way.
 * Answering is his reply: it clears the question on the server.
 */
export function OpenQuestions({ questions }: { questions: OpenQuestion[] }) {
  const router = useRouter();
  if (questions.length === 0) return null;
  return (
    <section aria-labelledby="questions-title" className="hq-questions" data-testid="open-questions">
      <h2 id="questions-title" className="hq-h2">
        {LAYER.questionsHeading}
      </h2>
      <ul className="hq-questions-list">
        {questions.map((q) => (
          <li key={q.id} className="hq-card hq-ask hq-q" data-testid="open-question">
            <p className="hq-small flex items-center gap-1.5 font-medium">
              <PixelIcon name={iconOf(q.from)} className="h-4 w-4" />
              {titleOf(q.from)}
            </p>
            <p className="hq-body hq-q-text">{q.body}</p>
            <button
              type="button"
              className="hq-link-btn hq-q-reply"
              aria-label={`Reply to ${titleOf(q.from)}`}
              onClick={() => {
                setReply({ id: q.id, from: q.from, body: q.body });
                if (q.chat !== "room" && q.from !== "staff") router.push(`/hq/team?desk=${headOf(q.from).key}`, { scroll: false });
              }}
            >
              {LAYER.reply}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
