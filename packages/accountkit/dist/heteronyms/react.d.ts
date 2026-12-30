import type { AccountSwitchTarget } from "../AccountMenu.js";
import { type CircleMember, type HeteronymKind } from "./types.js";
import { type HeteronymLabels } from "./labels.js";
export { DEFAULT_HETERONYM_LABELS, heteronymLabelsFor, type HeteronymLabels, } from "./labels.js";
export interface UseHeteronymsOptions {
    /** Base auth path. Default `"/api/auth"`. */
    basePath?: string;
    /** Disable automatic fetching (e.g. while signed out). Default `true`. */
    enabled?: boolean;
}
export interface HeteronymCircleResponse {
    members: CircleMember[];
    targets: AccountSwitchTarget[];
    holderId: string | null;
    currentId: string | null;
    canCreate: boolean;
    max: number;
}
/**
 * React hook for Heteronyms. Plugs directly into `<AccountMenu>`:
 *
 *   const { targets, switchTo } = useHeteronyms();
 *   <AccountMenu accounts={targets} onSwitchAccount={switchTo} ... />
 */
export declare function useHeteronyms(options?: UseHeteronymsOptions): {
    loading: boolean;
    busy: boolean;
    error: string | null;
    reload: () => Promise<void>;
    switchTo: (targetUserId: string) => Promise<void>;
    createLife: (input: {
        name: string;
        kind?: HeteronymKind;
        note?: string;
    }) => Promise<CircleMember>;
    removeLife: (identityUserId: string) => Promise<void>;
    offerHandover: (identityUserId: string) => Promise<{
        token: string;
        expiresAt: string;
    }>;
    cancelHandover: (identityUserId: string) => Promise<void>;
    signOutAll: () => Promise<void>;
    members: CircleMember[];
    targets: AccountSwitchTarget[];
    holderId: string | null;
    currentId: string | null;
    canCreate: boolean;
    max: number;
};
export interface HeteronymPanelProps {
    /** Base auth path. Default `"/api/auth"`. */
    basePath?: string;
    /** Locale for built-in labels (`en`, `de`, `gsw`, `fr`, `it`, `ru`, `rm`). */
    locale?: string;
    informal?: boolean;
    labels?: HeteronymLabels;
    /** Path where `<HandoverAcceptForm />` lives, for building copyable handover URLs. */
    handoverPath?: string;
    /** Called after switching to another life. Defaults to `window.location.reload()`. */
    onSwitched?: (targetUserId: string) => void;
    /** Called after signing out all lives. Defaults to navigating to `homePath`. */
    onSignedOutAll?: () => void;
    homePath?: string;
    /** Hide outer heading when embedded inside an `<AccountPanel>` section. */
    embedded?: boolean;
}
/**
 * Self-contained heteronym management UI: view all lives in your circle,
 * switch between them in one click, create new independent lives, generate
 * single-use handover links, remove lives, or sign out the whole circle.
 */
export declare function HeteronymPanel({ basePath, locale, informal, labels: customLabels, handoverPath, onSwitched, onSignedOutAll, homePath, embedded, }: HeteronymPanelProps): import("react").JSX.Element;
export interface HandoverAcceptFormProps {
    token: string;
    basePath?: string;
    locale?: string;
    informal?: boolean;
    labels?: HeteronymLabels;
    signInPath?: string;
    onAccepted?: (result: {
        userId: string;
        email: string;
        name: string;
    }) => void;
}
/**
 * Drop-in form for accepting a single-use heteronym handover link.
 */
export declare function HandoverAcceptForm({ token, basePath, locale, informal, labels: customLabels, signInPath, onAccepted, }: HandoverAcceptFormProps): import("react").JSX.Element;
//# sourceMappingURL=react.d.ts.map