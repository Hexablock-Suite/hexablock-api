import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { ErrorDto } from '../adapters/http/error.dto.js';
import { RATE_LIMIT_HEADER_DEFINITIONS } from '../adapters/http/rate-limit.headers.js';

// The UI lives at /docs. The JSON document lives at /docs-json.
const DOCS_PATH = 'docs';

// The served document and the committed openapi/openapi.json both come from
// this function. scripts/openapi/export.js calls it on the built app.
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('HexaBlock API')
    .setDescription('Users, progress, leaderboards and level definitions.')
    .setVersion('0.0.1')
    .addBearerAuth()
    .build();
  // ErrorDto is in the document even before an endpoint names it, so the
  // client can generate the error type (API-FR-06).
  const document = SwaggerModule.createDocument(app, config, { extraModels: [ErrorDto] });
  // The answers of sign-up and sign-in name the headers of the rate limit
  // with a $ref, so the document holds each definition once (#170).
  document.components = {
    ...document.components,
    headers: { ...document.components?.headers, ...RATE_LIMIT_HEADER_DEFINITIONS },
  };
  return document;
}

// Reads TRUST_PROXY: the number of proxy hops in front of the API (#264). The
// rate limit of sign-up and sign-in counts by the client address. An unset or
// empty variable gives no number, so the API trusts no proxy. Any other value
// that is not a whole number of 1 or more stops the start, as a wrong
// AUTH_RATE_LIMIT does. `true` stops the start too: Express would then take
// the leftmost address of X-Forwarded-For, which a client can invent.
function readTrustProxy(env: NodeJS.ProcessEnv = process.env): number | undefined {
  const value = (env.TRUST_PROXY ?? '').trim();
  if (value === '') {
    return undefined;
  }
  const hops = Number(value);
  if (!/^\d+$/.test(value) || hops < 1) {
    throw new Error(
      `TRUST_PROXY holds "${env.TRUST_PROXY}", which is not a whole number of 1 or more.`,
    );
  }
  return hops;
}

export function configureHttpApp(app: INestApplication): void {
  const proxyHops = readTrustProxy();
  if (proxyHops !== undefined) {
    // INestApplication has no `set` of Express, so the setting goes to the
    // instance of the HTTP adapter.
    const express = app.getHttpAdapter().getInstance() as {
      set(setting: 'trust proxy', hops: number): void;
    };
    express.set('trust proxy', proxyHops);
  }
  // Every route is served under the /v1 URI version prefix (decision of
  // 2026-11-23, recorded in docs/REQUIREMENTS.md). No other form of HTTP
  // versioning: the prefix is exactly v1.
  app.setGlobalPrefix('v1');
  SwaggerModule.setup(DOCS_PATH, app, () => buildOpenApiDocument(app), {
    jsonDocumentUrl: `${DOCS_PATH}-json`,
  });
}
