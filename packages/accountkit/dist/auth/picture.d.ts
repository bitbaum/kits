/**
 * A person's picture is kept as a small square in their own row: no file
 * store, no address anyone else can fetch, gone with the account. These are
 * the rules both ends hold: the browser draws it this small, and the server
 * refuses anything else (./server, `user.update`).
 */
export declare const PICTURE_SIDE = 192;
export declare const PICTURE_MAX_CHARS: number;
/** Whether this may be a person's `image`: none, an https or same-site address, or a small picture. */
export declare function acceptablePicture(value: unknown): boolean;
//# sourceMappingURL=picture.d.ts.map