import assert from "node:assert/strict";
import { lookup } from "node:dns/promises";
import { once } from "node:events";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { after, before, test } from "node:test";
import { NestFactory } from "@nestjs/core";
import sharp from "sharp";

// Exercise the compiled application, including its real DNS lookup and socket pools.
const requests = [];
let connections = 0;
let app;
let cdn;
let other;
let fixtureIP;
const fixture = createServer();

before(async () => {
    const local = Object.values(networkInterfaces())
        .flat()
        .map(({ address }) => address);
    fixtureIP = (await lookup("cdn.test", { family: 4 })).address;
    assert.ok(local.includes(fixtureIP));
    assert.equal(
        (await lookup("other.test", { family: 4 })).address,
        fixtureIP,
    );

    const image = await sharp({
        create: { width: 120, height: 100, channels: 3, background: "red" },
    })
        .png()
        .toBuffer();
    fixture.on("connection", () => {
        connections += 1;
    });
    fixture.on("request", (req, res) => {
        requests.push({
            path: req.url,
            authenticated: !!req.headers.authorization,
        });
        if (req.url === "/images/redirect") {
            res.writeHead(302, { location: `${other}/photo` });
        } else if (req.url === "/images/partner") {
            res.writeHead(302, { location: `${other}/shared/photo` });
        } else if (req.url === "/images/relative") {
            res.writeHead(302, { location: "/images/photo" });
        } else {
            res.writeHead(200, { "Content-Type": "image/png" });
            res.end(image);
            return;
        }
        res.end();
    });
    fixture.listen(0, "0.0.0.0");
    await once(fixture, "listening");
    const { port } = fixture.address();
    cdn = `http://cdn.test:${port}`;
    other = `http://other.test:${port}`;
    process.env.ALLOW_SOURCES = "*";
    process.env.ALLOW_PRIVATE_SOURCES = `${cdn}/images/,${other}/shared/`;
    process.env.BASIC_AUTHS = `${encodeURIComponent(`${cdn}/images/`)}:fixture:test`;
    const { AppModule } = await import("../dist/app.module.js");
    app = await NestFactory.create(AppModule, {
        logger: false,
        abortOnError: false,
    });
    await app.listen(0, "127.0.0.1");
});

after(async () => {
    await app?.close();
    await fixture[Symbol.asyncDispose]();
});

async function optimize(src) {
    const url = new URL("/optimize", await app.getUrl());
    url.search = new URLSearchParams({ src, size: "100", format: "webp" });
    return fetch(url);
}

async function expectDenied(src) {
    const response = await optimize(src);
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "SOURCE_NOT_ALLOWED");
}

void test("wildcard rejects the private DNS answer and literal before opening a socket", async () => {
    const count = connections;
    await expectDenied(`${other}/photo`);
    await expectDenied(`http://${fixtureIP}:${fixture.address().port}/photo`);
    assert.equal(connections, count);
});

void test("only the allowed directory can use the private connection pool", async () => {
    const start = requests.length;
    const response = await optimize(`${cdn}/images/relative`);
    assert.equal(response.status, 200);
    const metadata = await sharp(
        Buffer.from(await response.arrayBuffer()),
    ).metadata();
    assert.equal(metadata.format, "webp");
    assert.equal(metadata.width, 100);
    await expectDenied(`${cdn}/other/photo`);
    assert.deepEqual(requests.slice(start), [
        { path: "/images/relative", authenticated: true },
        { path: "/images/photo", authenticated: true },
    ]);
});

void test("a redirect to another allowed origin does not forward Basic Auth", async () => {
    const start = requests.length;
    const response = await optimize(`${cdn}/images/partner`);
    assert.equal(response.status, 200);
    await response.body.cancel();
    assert.deepEqual(requests.slice(start), [
        { path: "/images/partner", authenticated: true },
        { path: "/shared/photo", authenticated: false },
    ]);
});

void test("a redirect cannot extend the allowed directory on another host", async () => {
    const start = requests.length;
    await expectDenied(`${cdn}/images/redirect`);
    assert.deepEqual(requests.slice(start), [
        { path: "/images/redirect", authenticated: true },
    ]);
});
