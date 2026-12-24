export type MailroomActionsTriggerResult =
  | { triggered: true; queuedAt: string }
  | { triggered: false; reason: "missing_secret"; message: string }
  | { triggered: false; reason: "webhook_error"; status?: number };

export type MailroomActionWebhookPayload = {
  event: "mailroom_action";
  actionType: string;
  accountId: string;
  messageId: string | null;
  queuedAt: string;
  actionId?: string;
};
