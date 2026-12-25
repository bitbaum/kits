/**
 * A person's picture is kept as a small square in their own row: no file
 * store, no address anyone else can fetch, gone with the account. These are
 * the rules both ends hold: the browser draws it this small, and the server
 * refuses anything else (./server, `user.update`).
 */
export const PICTURE_SIDE = 192;
export const PICTURE_MAX_CHARS = 64 * 1024;
/** Whether this may be a person's `image`: none, an https or same-site address, or a small picture. */
export function acceptablePicture(value) {
    if (value === null || value === undefined || value === "")
        return true;
    if (typeof value !== "string")
        return false;
    if (value.startsWith("data:"))
        return (value.length <= PICTURE_MAX_CHARS &&
            /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value));
    if (value.length > 2048)
        return false;
    return /^https:\/\//i.test(value) || /^\/(?![/\\])/.test(value);
}
//# sourceMappingURL=picture.js.map