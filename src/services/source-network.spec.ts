import type { LookupAddress, LookupAllOptions } from "node:dns";
import { addressAllowed, checkedLookup } from "./source-network.js";

type LookupAll = (
    hostname: string,
    options: LookupAllOptions,
    callback: (error: Error | null, answers: LookupAddress[]) => void,
) => void;
const lookup = vi.hoisted(() => vi.fn<LookupAll>());
vi.mock("node:dns", () => ({ lookup }));

describe("image source addresses", () => {
    it.each(["1.1.1.1", "2606:4700:4700::1111"])(
        "accepts public %s",
        (address) => {
            expect(addressAllowed(address, "public")).toBe(true);
            expect(addressAllowed(address, "private")).toBe(false);
        },
    );

    it.each(["10.0.0.1", "172.16.0.1", "192.168.1.1", "fd12::1"])(
        "requires explicit private access for %s",
        (address) => {
            expect(addressAllowed(address, "public")).toBe(false);
            expect(addressAllowed(address, "private")).toBe(true);
        },
    );

    it.each([
        "127.0.0.1",
        "0.0.0.0",
        "169.254.169.254",
        "168.63.129.16",
        "100.100.100.200",
        "224.0.0.1",
        "::1",
        "::",
        "::ffff:127.0.0.1",
        "fd00:ec2::254",
        "fe80::1",
        "2001:db8::1",
    ])("rejects special address %s in both modes", (address) => {
        expect(addressAllowed(address, "public")).toBe(false);
        expect(addressAllowed(address, "private")).toBe(false);
    });

    it("only returns verified answers to the socket and rechecks every lookup", () => {
        const answer = { address: "1.1.1.1", family: 4 };
        const answers = [answer];
        lookup.mockImplementation((_host, _options, callback) =>
            callback(null, answers),
        );
        const resolve = checkedLookup("public");
        const callback = vi.fn();
        resolve("cdn.test", { all: true }, callback);
        expect(callback).toHaveBeenLastCalledWith(null, [answer]);
        resolve("cdn.test", {}, callback);
        expect(callback).toHaveBeenLastCalledWith(
            null,
            answer.address,
            answer.family,
        );
        answers.push({ address: "10.0.0.1", family: 4 });
        resolve("cdn.test", { all: true }, callback);
        expect(callback).toHaveBeenLastCalledWith(
            expect.objectContaining({ status: 403 }),
            "",
            0,
        );
    });

    it("reports DNS failures without connecting", () => {
        const failure = new Error("DNS failure");
        lookup.mockImplementation((_host, _options, callback) =>
            callback(failure, []),
        );
        const callback = vi.fn();
        checkedLookup("public")("cdn.test", {}, callback);
        expect(callback).toHaveBeenCalledWith(failure, "", 0);
    });
});
