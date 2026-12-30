/** Request outcomes for product logging. No identity or request payload crosses this interface. */
export type AuthEvent = {
    action: "registration" | "sign_in" | "verification" | "link";
    method: "password" | "email_link" | "email_code" | "passkey" | "social" | "google" | "orangecat" | "github" | "other";
    outcome: "accepted" | "rejected" | "rate_limited" | "unavailable";
    status: number;
};
type Attempt = Pick<AuthEvent, "action" | "method">;
export declare function authAttempt(request: Request): Attempt | undefined;
export declare function authEvent(attempt: Attempt, response: Response): AuthEvent;
export {};
//# sourceMappingURL=events.d.ts.map