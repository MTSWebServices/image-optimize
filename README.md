# Image Optimize

High-performance microservice for on-the-fly image optimization, resizing, and format conversion

[![Docker Image](https://img.shields.io/docker/v/mtsrus/image-optimize?label=Docker&logo=docker&sort=semver)](https://hub.docker.com/r/mtsrus/image-optimize)
[![Docker Pulls](https://img.shields.io/docker/pulls/mtsrus/image-optimize?logo=docker)](https://hub.docker.com/r/mtsrus/image-optimize)
[![Codacy Badge](https://app.codacy.com/project/badge/Grade/042786e7f0304d1ea29d83f8c1522a55)](https://www.codacy.com/gh/MobileTeleSystems/image-optimize/dashboard)
[![GitHub license](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Contributor Covenant](https://img.shields.io/badge/Contributor%20Covenant-2.1-4baaaa.svg)](CODE_OF_CONDUCT.md)

[Quick Start](#quick-start) •
[API Reference](#api-reference) •
[Configuration](#configuration) •
[Deployment](#deployment) •
[Contributing](#contributing)

---

## Overview

**Image Optimize** is a lightweight, production-ready microservice that optimizes images dynamically.
Built with [NestJS](https://nestjs.com/) and powered by [Sharp](https://sharp.pixelplumbing.com/),
it delivers exceptional performance for modern web applications.

### Why Image Optimize?

Optimizing images is critical for web performance, reducing page load times, saving bandwidth, and improving SEO rankings.
This microservice handles all optimization on-the-fly, requiring no pre-processing or storage of optimized variants.

### Features

| Feature | Description |
| --- | --- |
| **Dynamic Resizing** | Resize images to any width, perfect for responsive designs |
| **Smart Compression** | Reduce file sizes with configurable quality settings (1-100) |
| **Modern Formats** | Convert to WebP, AVIF, JPEG, or PNG on demand |
| **High Performance** | Average processing time ~200ms per image |
| **Prometheus Metrics** | Built-in `/metrics` endpoint for monitoring |
| **Security Controls** | Allowlist for sources, size restrictions, Basic Auth support |
| **Docker Ready** | Production-optimized container image |

---

## Quick Start

### Using Docker (Recommended)

```bash
# Replace example.com with your image origin.
docker run -d --name image-optimize -p 3000:3000 \
  -e ALLOW_SOURCES="https://example.com" mtsrus/image-optimize
```

### Test the Service

Open in your browser or use curl:

```bash
curl "http://localhost:3000/optimize?src=https://example.com/image.png&size=800&format=webp"
```

### Example Request

```text
http://localhost:3000/optimize?src=https://example.com/photo.jpg&size=1200&format=avif&quality=85
```

---

## API Reference

### `GET /optimize`

Optimizes and returns an image based on the provided parameters.

#### Parameters

| Parameter | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `src` | string | ✅ | — | URL-encoded source image URL |
| `size` | integer | ✅ | — | Target width in pixels |
| `format` | string | ✅ | — | Output format: `auto`, `jpeg`, `png`, `webp`, `avif` |
| `quality` | integer | ❌ | format default | Compression quality (1-100) |

#### Response

- **Success (200)**: Returns the optimized image with appropriate `Content-Type` header
- **Errors**: JSON with `statusCode`, `code`, `message` and `traceId`. The `X-Trace-Id` header is returned on all requests.

`size` and `quality` must be decimal integers. Images are oriented using EXIF before resizing and are never enlarged.

With `format=auto`, the service negotiates the output using the request's `Accept` header.
It respects quality weights and exclusions (`q=0`). AVIF and WebP require an explicit media type;
wildcards alone do not advertise modern codec support. With no preference, JPEG sources (`.jpg` or `.jpeg`)
default to JPEG and other sources default to PNG to preserve transparency. Explicit formats ignore `Accept`.

Auto responses include `Vary: Accept`. Forward `Accept` through proxies and configure shared caches to
honor `Vary` or key variants by the negotiated format. Do not cache auto responses by URL alone.

| Status | Error code | Meaning |
| --- | --- | --- |
| 400 | `INVALID_REQUEST` | Invalid parameters or size not allowed |
| 403 | `SOURCE_NOT_ALLOWED` | Source not allowed |
| 404 | `NOT_FOUND` | Original image or route not found |
| 406 | `NOT_ACCEPTABLE` | No supported output matches `Accept` for `format=auto` |
| 413 | `IMAGE_TOO_LARGE` | Input exceeds the download byte limit or Sharp pixel limit |
| 415 | `UNSUPPORTED_IMAGE_TYPE` | Unsupported image format |
| 422 | `INVALID_IMAGE` | Empty or corrupt image |
| 500 | `INTERNAL_ERROR` | Unexpected processing error |
| 502 | `IMAGE_FETCH_FAILED` | Source request failed |
| 504 | `IMAGE_FETCH_TIMEOUT` | Source request timed out |

#### Example

```bash
# Convert to WebP with 80% quality, resized to 1920px width
curl -o optimized.webp \
  "http://localhost:3000/optimize?src=https%3A%2F%2Fexample.com%2Fimage.png&size=1920&format=webp&quality=80"
```

### `GET /metrics`

Returns Prometheus runtime metrics, request and error counters, download and processing time,
input and output sizes, and Sharp processing and queue gauges. Request URLs and trace IDs are not metric labels.

```bash
curl http://localhost:3000/metrics
```

---

### Health checks

- `GET /health/live` checks that the process is responding.
- `GET /health/ready` returns 200 when ready and 503 during shutdown.

## Configuration

Settings are validated at startup. Invalid values stop startup. Environment variables take precedence over `.env`.

### Core Settings

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP server port |
| `SHARP_CONCURRENCY` | `0` | libvips thread count (`0` = auto-detect CPU cores) |

### Security Settings

| Variable | Default | Description |
| --- | --- | --- |
| `ALLOW_SIZES` | `100-1920` | Allowed output sizes (comma-separated values or ranges) |
| `ALLOW_SOURCES` | Required | Comma-separated public HTTP(S) sources, or `*` for all public sites |
| `ALLOW_PRIVATE_SOURCES` | None | Explicit internal HTTP(S) origins with optional paths, no wildcards |
| `FETCH_TIMEOUT` | `15000` | Total milliseconds for the whole download, including redirects |
| `FETCH_MAX_SIZE` | `20971520` | Download limit in bytes (20 MiB), enforced while reading the body |
| `FETCH_MAX_REDIRECTS` | `5` | Maximum redirects (0 to 20; 0 disables redirects) |
| `BASIC_AUTHS` | — | Basic auth credentials for sources (see format below) |

#### ALLOW_SIZES Examples

```bash
# Allow specific sizes only
-e ALLOW_SIZES="320,640,1024,1920"

# Allow a range
-e ALLOW_SIZES="100-2000"

# Mix of specific values and ranges
-e ALLOW_SIZES="320,640,1024-1920"
```

#### ALLOW_SOURCES Examples

**Migration:** `ALLOW_SOURCES` is now mandatory. Missing or blank values stop startup.
For access to arbitrary public sites, set `ALLOW_SOURCES="*"` explicitly.
Move trusted internal CDNs to `ALLOW_PRIVATE_SOURCES`. Both lists accept literal or URL-encoded entries.

```bash
# Exact origins and optional directory restrictions
-e ALLOW_SOURCES="https://example.com,https://cdn.example.com/images/"

# Subdomains only, not the apex domain
-e ALLOW_SOURCES="https://*.example.com"

# Equivalent encoded syntax for older deployments
-e ALLOW_SOURCES="https%3A%2F%2Fcdn.example.com%2F,https%3A%2F%2Fimages.example.org%2F"

# Any public website and one trusted internal CDN
-e ALLOW_SOURCES="*" -e ALLOW_PRIVATE_SOURCES="https://cdn.internal.example.com/assets/"
```

Rules match the scheme, hostname, effective port and path boundary. Do not include credentials,
query strings or fragments in a rule. Pass `src` as a single query parameter, encoded once.
Percent escapes in signed source URLs are preserved.

Each redirect is checked separately. Public sources must resolve to public addresses only.
An explicit private rule takes precedence and requires RFC 1918 IPv4 or unique-local IPv6 addresses.
Loopback, link-local and special-purpose destinations are blocked even for private sources.
Connections use the checked DNS answers. Also restrict network egress at the deployment boundary,
especially access to cloud metadata endpoints. Only allow internal content safe to expose to callers.

#### BASIC_AUTHS Format

Use an exact HTTPS origin and optionally a directory. Credentials do not grant access by themselves.
The first matching entry is selected separately for each request, including redirects.

```bash
# Format: encodeURIComponent(url):encodeURIComponent(login):encodeURIComponent(password)
-e BASIC_AUTHS="https%3A%2F%2Fsecure.example.com%2F:admin:secret123"
```

---

## Deployment

### Docker Compose

```yaml
services:
  image-optimize:
    image: mtsrus/image-optimize:latest
    restart: always
    ports:
      - "3000:3000"
    environment:
      - PORT=3000
      - ALLOW_SIZES=320,640,1024,1280,1920
      - ALLOW_SOURCES=https%3A%2F%2Fcdn.yoursite.com%2F
    healthcheck:
      test: ["CMD", "wget", "-q", "--spider", "http://127.0.0.1:3000/health/live"]
      interval: 30s
      timeout: 10s
      retries: 3
```

### Kubernetes

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: image-optimize
spec:
  replicas: 3
  selector:
    matchLabels:
      app: image-optimize
  template:
    metadata:
      labels:
        app: image-optimize
    spec:
      containers:
        - name: image-optimize
          image: mtsrus/image-optimize:latest
          ports:
            - containerPort: 3000
          env:
            - name: ALLOW_SOURCES
              value: "https://cdn.example.com"
            - name: ALLOW_SIZES
              value: "320,640,1024,1280,1920"
          resources:
            requests:
              memory: "256Mi"
              cpu: "250m"
            limits:
              memory: "512Mi"
              cpu: "1000m"
          livenessProbe:
            httpGet:
                path: /health/live
                port: 3000
            initialDelaySeconds: 10
            periodSeconds: 30
          readinessProbe:
            httpGet:
              path: /health/ready
              port: 3000
            periodSeconds: 5
---
apiVersion: v1
kind: Service
metadata:
  name: image-optimize
spec:
  selector:
    app: image-optimize
  ports:
    - port: 80
      targetPort: 3000
```

### Outbound network policy

The examples above configure the application, not the firewall. Prefer explicit CDN origins.
Allow DNS only to trusted resolvers and outbound HTTPS only to required destinations. Apply the same
policy to IPv4 and IPv6. Deny cloud metadata, host management and unrelated internal services. Allow
only the specific private CDN and port if needed. Avoid logging signed URLs or authorization headers.

- **Docker:** use a dedicated bridge, not host networking. Enforce egress at the host firewall or
  an egress gateway. Restrict access to the Docker host itself as well as forwarded traffic. Publishing
  port 3000 does not restrict outbound traffic. An internal-only network is suitable for the test below,
  but will not provide public CDN connectivity.
- **Kubernetes:** use a CNI that enforces egress. Start with a default-deny egress `NetworkPolicy` for
  pods labeled `app: image-optimize`, then allow cluster DNS (UDP and TCP 53) and the CDN destinations.
  Standard `NetworkPolicy` cannot match DNS names. For rotating CDN addresses, use a DNS-aware CNI or
  an egress gateway. Verify node and metadata access restrictions separately with your cloud provider.

If using `ALLOW_SOURCES=*`, isolate the workload from sensitive networks and limit outbound ports at
the network layer. See the [security model](SECURITY.md#image-source-policy-2x) before enabling private access.

### Production Recommendations

- **Scaling**: Run multiple replicas behind a load balancer
- **Caching**: Use a CDN or reverse proxy (nginx, Varnish) to cache optimized images
- **Memory**: Allocate at least 256MB RAM per instance
- **Monitoring**: Scrape `/metrics` endpoint with Prometheus

---

## Frontend Integration

### React Component

Use our official React component for seamless integration:

```bash
npm install @mts-pjsc/image-optimize
```

```jsx
import { Image } from '@mts-pjsc/image-optimize';

<Image
  alt="Optimized image"
  src="https://cdn.example.com/photo.jpg"
/>
```

The component automatically handles size detection and format negotiation with the optimization service.

👉 [image-optimize-react on GitHub](https://github.com/MobileTeleSystems/image-optimize-react)

---

## Development

### Prerequisites

- Node.js 26.x
- npm 10+

### Local Setup

```bash
# Clone the repository
git clone https://github.com/MobileTeleSystems/image-optimize.git
cd image-optimize

# Install dependencies
npm install

# Run in development mode (or configure ALLOW_SOURCES in .env)
export ALLOW_SOURCES="https://cdn.example.com"
npm run start:dev

# Run tests
npm test

# Run e2e tests
npm run test:e2e

# Build the production image and test the network policy (requires a local Docker Engine)
npm run test:network

# Build for production
npm run build

# Run the optional Docker test stage
docker build --target test .
```

### Project Structure

```text
src/
├── controllers/
│   ├── optimize-controller/   # Main optimization endpoint
│   └── metrics/               # Prometheus metrics endpoint
├── services/
│   ├── optimize.service.ts    # Image processing logic (Sharp)
│   ├── img-loader.service.ts  # Remote image fetching
│   └── allow.service.ts       # Security validations
├── enums/
│   └── formats.ts             # Supported output formats
└── main.ts                    # Application entry point
```

---

## Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'feat: add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

---

## Links

- [Docker Hub](https://hub.docker.com/r/mtsrus/image-optimize)
- [GitHub Repository](https://github.com/MobileTeleSystems/image-optimize)
- [React Component](https://github.com/MobileTeleSystems/image-optimize-react)
- [Report a Bug](https://github.com/MobileTeleSystems/image-optimize/issues)
- [Security Policy](SECURITY.md)

---

**Made with ❤️ by [MTS](https://github.com/MobileTeleSystems)**
