"use client";

import { useEffect, useState } from "react";
import {
  conversationTitle,
  otherPeople,
  searchConversations,
  type MessengerAgent,
  type MessengerConversation,
  type MessengerMessage,
} from "../messenger.js";
import { IconCheck, IconPencil, IconUsers } from "./icons.js";
import { MessengerAvatar } from "./MessageAttachments.js";
import type { MessengerLabels } from "./messenger-labels.js";
import { Sheet } from "./Sheet.js";

/** How many conversations one forward may go to: a copy is a message each. */
export const FORWARD_MAX = 5;

/**
 * Forward a message: choose conversations (the viewer's own, newest first,
 * searchable), then send one copy to each. Nothing is sent until Send.
 */
export function ForwardSheet({
  message,
  conversations,
  viewerId,
  agents,
  labels,
  onClose,
  onSend,
}: {
  message: MessengerMessage | null;
  conversations: readonly MessengerConversation[];
  viewerId: string;
  agents: readonly MessengerAgent[];
  labels: MessengerLabels;
  onClose: () => void;
  onSend: (message: MessengerMessage, conversationIds: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  useEffect(() => {
    setQuery("");
    setChosen([]);
  }, [message]);

  const title = (c: MessengerConversation) => conversationTitle(c, viewerId, labels.titles, agents);
  // Every conversation the viewer can still write in, but the one it came from.
  const shown = searchConversations(conversations, query, title).filter(
    (c) =>
      c.id !== message?.threadId &&
      c.participants.find((p) => p.actorId === viewerId)?.canWrite !== false,
  );

  return (
    <Sheet
      open={message !== null}
      onClose={onClose}
      title={labels.forwardTitle}
      closeLabel={labels.close}
    >
      <div className="ck-msgr-forward">
        <input
          className="ck-msgr-forward-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={labels.forwardSearch}
          aria-label={labels.forwardSearch}
        />
        <ul className="ck-msgr-forward-list">
          {shown.map((c) => {
            const people = otherPeople(c, viewerId, agents);
            const face = people.length === 1 ? people[0] : undefined;
            const on = chosen.includes(c.id);
            const full = !on && chosen.length >= FORWARD_MAX;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  className="ck-msgr-forward-row"
                  aria-pressed={on}
                  disabled={full}
                  onClick={() =>
                    setChosen((now) => (on ? now.filter((id) => id !== c.id) : [...now, c.id]))
                  }
                >
                  <MessengerAvatar
                    name={face?.name ?? title(c)}
                    src={face?.avatarUrl}
                    size="sm"
                    fallback={people.length > 1 ? <IconUsers /> : <IconPencil />}
                  />
                  <span className="ck-msgr-forward-name ck-truncate">{title(c)}</span>
                  <span className="ck-msgr-forward-tick" aria-hidden>
                    {on && <IconCheck />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          className="ck-msgr-btn ck-msgr-btn-primary"
          disabled={chosen.length === 0}
          onClick={() => message && onSend(message, chosen)}
        >
          {labels.forwardSend.replace("{n}", String(chosen.length || ""))}
        </button>
      </div>
    </Sheet>
  );
}
