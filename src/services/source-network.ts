import { ForbiddenException } from "@nestjs/common";
import { lookup } from "node:dns";
import { isIP, type LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";
import { Agent } from "undici";

type Access = "public" | "private";

export function addressAllowed(address: string, access: Access) {
    const ip = ipaddr.process(address);
    const range = ip.range();
    // Platform endpoints that fall inside otherwise routable ranges.
    if (["168.63.129.16", "fd00:ec2::254"].includes(ip.toString()))
        return false;
    if (access === "private")
        return range === "private" || range === "uniqueLocal";
    if (range !== "unicast") return false;
    // Only globally allocated IPv6 unicast space (2000::/3).
    return ip.kind() === "ipv4" || (ip.toByteArray()[0] & 0xe0) === 0x20;
}

export function checkLiteral(url: URL, access: Access) {
    const host = url.hostname.startsWith("[")
        ? url.hostname.slice(1, -1)
        : url.hostname;
    // Numeric hosts bypass the socket lookup callback.
    if (isIP(host) && !addressAllowed(host, access))
        throw new ForbiddenException();
}

export function checkedLookup(access: Access): LookupFunction {
    return (hostname, options, callback) => {
        // The socket connects to these exact answers, without a second DNS lookup.
        lookup(hostname, { ...options, all: true }, (error, answers) => {
            if (error) return callback(error, "", 0);
            if (
                !answers.length ||
                !answers.every(({ address }) => addressAllowed(address, access))
            ) {
                return callback(new ForbiddenException(), "", 0);
            }
            if (options.all) return callback(null, answers);
            callback(null, answers[0].address, answers[0].family);
        });
    };
}

export function sourceAgent(access: Access) {
    return new Agent({ connect: { lookup: checkedLookup(access) } });
}
