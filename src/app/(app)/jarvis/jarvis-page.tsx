import Link from "next/link";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { QuickAddButton } from "@/components/shell/quick-add";
import { PlaceTabs } from "@/components/shell/place-tabs";
import { AppBar } from "@/components/shell/mobile-chrome";
import { ActionButton } from "@/components/action-form";
import { ChatHost } from "@/components/jarvis/chat-host";
import { NewChatButton } from "@/components/jarvis/new-chat-button";
import type { UiMessage } from "@/components/jarvis/types";
import type { IdeaCloud } from "@/lib/idea-clouds";
import type { SkyCounts } from "@/lib/sky-home";
import { formatIn } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { jarvisStatus } from "@/server/jarvis/providers";
import { env } from "@/server/env";
import { deleteConversationAction } from "./actions";
import { HistorySheet } from "./history-sheet";
import { ChatViewport } from "@/components/jarvis/chat-viewport";

const QUIET =
  "flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-full px-2.5 max-sm:px-1 text-[0.8125rem] font-semibold text-text-2 transition-colors hover:bg-surface-2 hover:text-text";

type Conv = { id: string; title: string; lastMessageAt: Date };

export function JarvisPage({
  conversations,
  activeId,
  messages,
  tz,
  ask,
  connect,
  ideas,
  voice,
  home,
  planWeek,
  version,
}: {
  conversations: Conv[];
  activeId: string | null;
  messages: UiMessage[];
  tz: string;
  /** A first message to put in the box (from onboarding ideas); the user still taps Send. */
  ask?: string;
  /** Not connected yet (bank, Canvas, calendar): Jarvis suggests them on his home screen. */
  connect?: string[];
  /** Idea clouds for the empty chat (lib/idea-clouds). */
  ideas?: IdeaCloud[];
  /** Start talking right away (the mic on Today). */
  voice?: boolean;
  /** The skyling's cloud: its stars and suns. */
  home?: SkyCounts;
  /** This server render's id (page.tsx). */
  version: string;
  /** "Plan my week →" in the empty chat (services/planner/week.ts). */
  planWeek?: boolean;
}) {
  const status = jarvisStatus();
  const items = conversations.map((c) => ({ id: c.id, title: c.title, when: formatIn(c.lastMessageAt, tz, "MMM d") }));
  return (
    // Phones: pinned to the visible screen, above the tab bar or the keyboard (ChatViewport). Desktop: full height.
    <ChatViewport className="flex md:h-dvh">
      <aside className="hidden w-72 shrink-0 flex-col py-6 pr-2 pl-1 lg:flex">
        <nav className="flex-1 overflow-y-auto px-2" aria-label="Conversations">
          {items.length === 0 && <p className="px-3 py-2 text-sm text-muted">Your conversations will appear here.</p>}
          {items.map((c) => (
            <div key={c.id} className={cn("group flex items-center rounded-[1rem]", c.id === activeId ? "bg-surface shadow-soft" : "hover:bg-surface-2")}>
              <Link href={`/jarvis?c=${c.id}`} prefetch={false} className="min-w-0 flex-1 px-3.5 py-2.5">
                <span className="line-clamp-2 break-words text-sm">{c.title}</span>
                <span className="block text-xs text-muted">{c.when}</span>
              </Link>
              <ActionButton
                action={deleteConversationAction.bind(null, c.id)}
                confirm="Delete this conversation?"
                title="Delete conversation"
                className="mr-2 hidden rounded-full px-2 text-muted group-hover:block hover:text-danger"
              >
                ×
              </ActionButton>
            </div>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {/* The same top bar and horizon tabs as every other page (owner, 2026-12-06, "one way to move"). Earlier chats and New chat are
            two quiet words inside Chat. */}
        <AppBar flush />
        <div className="flex flex-wrap items-start px-5 md:px-6">
          {/* the tabs keep their whole width; at Extra large text the buttons go on the next line, to the right, rather than pushing Profile out */}
          <PlaceTabs className="mr-0! min-w-0 flex-[1_1_max-content]" />
          {/* Earlier chats, Capture and New chat: quiet buttons at the tabs' end, with their words from a small tablet up; on a phone they are
              their pictures, so the chat keeps its room. Capture stays until the add control is redesigned. */}
          <div className="ml-auto flex shrink-0 items-center">
            <span className="lg:hidden">
              <HistorySheet items={items} activeId={activeId} />
            </span>
            <QuickAddButton className={QUIET}>
              <PixelIcon name="edit" className="h-4 w-4" /> <span className="sr-only sm:not-sr-only">Capture</span>
            </QuickAddButton>
            <NewChatButton className={QUIET} />
          </div>
        </div>
        <div className="min-h-0 flex-1">
          <ChatHost
            key={activeId ?? "new"}
            pageVersion={version}
            conversationId={activeId}
            initialMessages={messages}
            initialPrompt={ask}
            connect={connect}
            ideas={ideas}
            startVoice={voice}
            home={home}
            planWeek={planWeek}
            module="home"
            availability={{ available: status.available, reason: status.reason, model: status.model }}
            askWhy={env().SKYLING_RATING_WHY === "on"}
          />
        </div>
      </div>
    </ChatViewport>
  );
}
