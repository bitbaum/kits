"use client";

import { useEffect, useState } from "react";
import {
  clockTime,
  type MessengerConversation,
  type MessengerEdit,
  type MessengerMessage,
  type MessengerReceipt,
  type MessengerTransport,
} from "../messenger.js";
import { MessengerAvatar } from "./MessageAttachments.js";
import type { MessengerLabels } from "./messenger-labels.js";
import { Sheet } from "./Sheet.js";

/** "14:02" today, "12 Nov, 14:02" before: a receipt is read at a glance. */
export function receiptTime(
  at: Date,
  locale?: string,
  timeZone?: string,
  now = new Date(),
): string {
  const day = (d: Date) =>
    new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone,
    }).format(d);
  if (day(at) === day(now)) return clockTime(at, locale, timeZone);
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(at);
}

type Loaded = {
  receipts: MessengerReceipt[] | null;
  edits: MessengerEdit[] | null;
  failed: boolean;
};

/**
 * "Info" on a message: for the viewer's own, who has it on their device and
 * who has read it, each with the time; for an edited message, what it said
 * before. Read on opening, never kept: a receipt changes while you look away.
 */
export function MessageInfo({
  message,
  conversation,
  viewerId,
  transport,
  labels,
  locale,
  timeZone,
  onClose,
}: {
  message: MessengerMessage | null;
  conversation: MessengerConversation | undefined;
  viewerId: string;
  transport: MessengerTransport;
  labels: MessengerLabels;
  locale?: string;
  timeZone?: string;
  onClose: () => void;
}) {
  const [loaded, setLoaded] = useState<Loaded>({ receipts: null, edits: null, failed: false });

  useEffect(() => {
    if (!message) return;
    setLoaded({ receipts: null, edits: null, failed: false });
    const control = new AbortController();
    const own = message.authorId === viewerId;
    Promise.all([
      own && transport.receipts ? transport.receipts(message, { signal: control.signal }) : null,
      message.editedAt && transport.edits
        ? transport.edits(message, { signal: control.signal })
        : null,
    ])
      .then(([receipts, edits]) => {
        if (control.signal.aborted) return;
        setLoaded({
          receipts:
            receipts?.map((r) => ({
              ...r,
              deliveredAt: r.deliveredAt ? new Date(r.deliveredAt) : null,
              readAt: r.readAt ? new Date(r.readAt) : null,
            })) ?? null,
          edits: edits?.map((e) => ({ ...e, replacedAt: new Date(e.replacedAt) })) ?? null,
          failed: false,
        });
      })
      .catch(() => {
        if (!control.signal.aborted) setLoaded((l) => ({ ...l, failed: true }));
      });
    return () => control.abort();
  }, [message, viewerId, transport]);

  const person = (actorId: string) => conversation?.participants.find((p) => p.actorId === actorId);
  const at = (date: Date) => receiptTime(date, locale, timeZone);

  return (
    <Sheet
      open={message !== null}
      onClose={onClose}
      title={labels.infoTitle}
      closeLabel={labels.close}
    >
      <div className="ck-msgr-info">
        {message?.body && <p className="ck-msgr-info-quote">{message.body}</p>}
        {loaded.failed && <p className="ck-msgr-problem">{labels.infoFailed}</p>}
        {loaded.receipts && (
          <ul className="ck-msgr-info-list">
            {loaded.receipts
              // An agent has what it is sent the moment it is stored: a row
              // saying it was "not delivered" would be untrue.
              .filter((receipt) => person(receipt.actorId)?.kind !== "ai")
              .map((receipt) => {
                const who = person(receipt.actorId);
                const name = who?.name ?? "";
                return (
                  <li key={receipt.actorId} className="ck-msgr-info-row">
                    <MessengerAvatar name={name} src={who?.avatarUrl} size="sm" />
                    <span className="ck-msgr-info-who">
                      <span className="ck-msgr-info-name ck-truncate">{name}</span>
                      <span className="ck-msgr-info-when">
                        {receipt.readAt
                          ? labels.readAt.replace("{time}", at(receipt.readAt))
                          : receipt.deliveredAt
                            ? labels.deliveredAt.replace("{time}", at(receipt.deliveredAt))
                            : labels.notDelivered}
                      </span>
                      {receipt.readAt &&
                        receipt.deliveredAt &&
                        receipt.deliveredAt.getTime() < receipt.readAt.getTime() && (
                          <span className="ck-msgr-info-when">
                            {labels.deliveredAt.replace("{time}", at(receipt.deliveredAt))}
                          </span>
                        )}
                    </span>
                  </li>
                );
              })}
          </ul>
        )}
        {loaded.edits && loaded.edits.length > 0 && (
          <section className="ck-msgr-info-edits" aria-label={labels.editHistory}>
            <h3 className="ck-msgr-info-heading">{labels.editHistory}</h3>
            <ol className="ck-msgr-info-list">
              {loaded.edits.map((edit, index) => (
                <li key={index} className="ck-msgr-info-edit">
                  <span className="ck-msgr-info-body">{edit.body}</span>
                  <span className="ck-msgr-info-when">
                    {labels.editedUntil.replace("{time}", at(edit.replacedAt))}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </Sheet>
  );
}
