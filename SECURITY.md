# Security Policy

## Supported Versions

We actively support the following versions of `image-optimize` with security updates:

| Version | Supported          |
| ------- | ------------------ |
| 2.x     | :white_check_mark: |
| 1.x     | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

If you discover a security vulnerability in `image-optimize`, report it privately.

### How to Report

1. **DO NOT** open a public GitHub issue for security vulnerabilities
2. [Report a vulnerability](https://github.com/MTSWebServices/image-optimize/security/advisories/new) on GitHub.
3. Remove credentials, signed URLs and customer data from examples and logs.

### What to Include

Please provide the following information in your report:

- **Description**: A clear description of the vulnerability
- **Impact**: What could an attacker accomplish by exploiting this vulnerability
- **Reproduction**: Step-by-step instructions to reproduce the issue
- **Version**: The version of `image-optimize` affected
- **Environment**: Relevant environment details (Node.js version, Docker version, etc.)
- **Suggested Fix** (optional): If you have ideas on how to fix the vulnerability

### Response Timeline

- **Initial Response**: Within 48 hours of receiving the report
- **Status Update**: Within 7 days with either a fix timeline or request for more information
- **Resolution**: Security patches will be released as soon as possible, typically within 14 days for critical issues

### Security Update Process

1. The vulnerability is confirmed and assessed
2. A fix is developed and tested
3. A security advisory is prepared
4. A new version is released with the fix
5. The security advisory is published with CVE (if applicable)

## Security Best Practices

When using `image-optimize`:

### For Package Consumers

- Always use the latest stable version
- Regularly update dependencies using `npm update` or `npm audit fix`
- Review the [CHANGELOG](./CHANGELOG.md) for security-related updates
- Use `npm audit` to check for known vulnerabilities in dependencies

### For Contributors

- Follow secure coding practices
- Run `npm audit` before submitting pull requests
- Never commit sensitive information (API keys, passwords, tokens)
- Test changes thoroughly with various configurations

## Dependency Security

This package relies on NestJS and related dependencies. We:

- Monitor security advisories for all dependencies
- Update dependencies promptly when security issues are discovered
- Use `npm audit` in our CI/CD pipeline
- Follow semantic versioning to ensure stable updates

## Image source policy (2.x)

`GET /optimize` makes an outbound request on behalf of the caller. Treat `src`, every redirect and
the downloaded bytes as untrusted. Source rules authorize destinations, **not callers**. Any caller
who can reach the endpoint can request content under an allowed path, including content retrieved
with the service's credentials. Authenticate callers and restrict access before enabling private sources.

- Prefer explicit HTTPS origins and narrow path rules. `ALLOW_SOURCES=*` deliberately allows callers to
  select public HTTP(S) hosts and ports. It is not a trusted CDN list. Restrict egress independently.
- Private rules take precedence and must explicitly match the origin and path. Keep unrelated services
  off the same trust boundary. Use read-only credentials scoped to an image directory on a dedicated CDN.
- Each hop is reauthorized. The loader selects credentials for the current URL and uses separate
  connection pools for public and private destinations. Numeric hosts are checked before `fetch`;
  the socket lookup validates all returned addresses and supplies them directly to the connector.
- Download size, time and redirect limits apply per request. Limit concurrency and request rates at
  ingress as well. A small compressed image may require substantial memory during decoding.

See [deployment controls](README.md#outbound-network-policy) for the network boundary.

### CodeQL decision

[Alert #3](https://github.com/MTSWebServices/image-optimize/security/code-scanning/3) (`js/request-forgery`,
revision `aeaf872`): **keep open for review**. The reported data flow from `src` to `fetch` is intentional.
It does not establish that a disallowed destination is reachable. Conversely, testing the application
alone does not establish that every deployment enforces the intended network boundary.

`npm run test:network` runs the compiled app and a local image server in a production container on an
internal Docker network. It uses real Docker DNS, sockets and the production Undici agents. It checks
that the public policy rejects a private DNS answer and IP literal before a connection, that allowed
images can be resized, that path restrictions still apply after a connection is opened, and that
redirects neither extend access nor carry credentials to an unrelated origin.

The fixture exercises private IPv4, not public Internet routing, TLS, live DNS changes or cloud egress
controls. Before accepting residual risk, verify those boundaries for the specific deployment, including
IPv6 where enabled, and review which callers may access authenticated content. Reassess after changes to
URL parsing, DNS, HTTP clients, redirects, authorization or network policy. Keep the CodeQL rule enabled.

## Disclosure Policy

When a security vulnerability is fixed:

1. We will credit the reporter (unless they wish to remain anonymous)
2. Details will be disclosed after a fix is available
3. We will publish a security advisory on GitHub
4. The vulnerability will be documented in the CHANGELOG

## Contact

For any security-related questions or concerns, please:

- Open a [GitHub Security Advisory](https://github.com/MTSWebServices/image-optimize/security/advisories/new)

---

Thank you for helping keep `image-optimize` and its users safe!
