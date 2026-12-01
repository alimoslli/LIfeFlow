/** What really happened after an answer or a message, in one line (from the action's own result). */
export function Notice({ done, error }: { done?: string; error?: string }) {
  if (!done && !error) return null;
  return (
    <p role={error ? "alert" : "status"} className="hq-notice" data-error={error ? "" : undefined}>
      {(error ?? done ?? "").slice(0, 200)}
    </p>
  );
}
