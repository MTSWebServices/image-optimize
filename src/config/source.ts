import { isIP } from "node:net";

export function sourceRule(value: string, name: string) {
    const url = URL.parse(value);
    const wildcard = url?.hostname.startsWith("*.") ?? false;
    const host = wildcard ? url?.hostname.slice(2) : url?.hostname;
    if (
        !url ||
        !host ||
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        host.includes("*") ||
        url.pathname.includes("*") ||
        (wildcard &&
            (name !== "ALLOW_SOURCES" || isIP(host) || !host.includes(".")))
    ) {
        throw new Error(`Invalid HTTP(S) source in ${name}`);
    }
    return {
        protocol: url.protocol,
        host,
        port: url.port,
        path: url.pathname,
        wildcard,
    };
}

export function matchesSource(url: URL, rule: ReturnType<typeof sourceRule>) {
    if (url.protocol !== rule.protocol || url.port !== rule.port) return false;
    const matchesHost = rule.wildcard
        ? url.hostname.endsWith(`.${rule.host}`)
        : url.hostname === rule.host;
    if (!matchesHost) return false;
    if (rule.path === "/") return true;
    // Do not let an upstream decoder reinterpret a restricted path.
    if (/%(?:2f|5c|25)/i.test(url.pathname)) return false;
    const directory = rule.path.endsWith("/") ? rule.path : `${rule.path}/`;
    return url.pathname === rule.path || url.pathname.startsWith(directory);
}
