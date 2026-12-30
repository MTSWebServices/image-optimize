import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";

const image = execFileSync("docker", ["build", "--load", "--quiet", "."], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
}).trim();
const network = `image-optimize-test-${randomUUID()}`;
const docker = (...args) => execFileSync("docker", args, { stdio: "inherit" });

docker("network", "create", "--internal", network);
try {
    docker(
        "run",
        "--rm",
        "--network",
        network,
        "--network-alias",
        "cdn.test",
        "--network-alias",
        "other.test",
        "--cap-drop=ALL",
        "--read-only",
        "--no-healthcheck",
        "--mount",
        `type=bind,source=${resolve("test/network.test.mjs")},target=/app/test/network.test.mjs,readonly`,
        image,
        "node",
        "--test",
        "--test-timeout=20000",
        "test/network.test.mjs",
    );
} finally {
    docker("network", "rm", network);
}
