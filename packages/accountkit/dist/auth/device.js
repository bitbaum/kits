/**
 * What to call the passkey made here, so two of them can be told apart
 * ("Chrome on Linux", "Safari on iPhone"). Read in the browser, shown only to
 * the person themselves, and kept only as the passkey's name.
 */
export function deviceName(agent, touchPoints = 0) {
    const system = /iPhone|iPod/.test(agent)
        ? "iPhone"
        : /iPad/.test(agent) || (/Macintosh/.test(agent) && touchPoints > 1)
            ? "iPad"
            : /Android/.test(agent)
                ? "Android"
                : /Windows/.test(agent)
                    ? "Windows"
                    : /Macintosh|Mac OS X/.test(agent)
                        ? "Mac"
                        : /CrOS/.test(agent)
                            ? "ChromeOS"
                            : /Linux/.test(agent)
                                ? "Linux"
                                : null;
    const browser = /Edg(e|A|iOS)?\//.test(agent)
        ? "Edge"
        : /OPR\//.test(agent)
            ? "Opera"
            : /Firefox\/|FxiOS\//.test(agent)
                ? "Firefox"
                : /Chrome\/|CriOS\//.test(agent)
                    ? "Chrome"
                    : /Safari\//.test(agent)
                        ? "Safari"
                        : null;
    return system && browser ? { browser, system } : null;
}
//# sourceMappingURL=device.js.map