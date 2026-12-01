import { PixelIcon } from "@/components/pixel/pixel-icon";

/**
 * One tap to an agent's own Claude Code chat (owner, 2026-12-01: he reads here and answers there, where replies are
 * instant). The address always comes from `chatUrl` for a chat HQ knows (hq/chat-links.ts); it opens in its own tab or
 * the Claude app, never inside HQ. Callers draw nothing when there is no chat.
 */
export function OpenChat({
  url,
  label = "Open chat",
  className = "hq-chat-open",
  testId = "open-chat",
}: {
  url: string;
  label?: string;
  className?: string;
  testId?: string;
}) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={className} data-testid={testId}>
      <PixelIcon name="link" className="h-4 w-4" />
      {label}
    </a>
  );
}
