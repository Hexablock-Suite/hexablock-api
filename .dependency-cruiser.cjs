const { join } = require('node:path');

// Layer rules of the Clean architecture (spec S6). The paths are relative to
// the repository root, where depcruise runs.
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-imports-only-domain',
      comment:
        'The domain imports nothing outside src/domain: no outer layer, no package (@nestjs/*, drizzle-orm, pg) and no Node built-in.',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { pathNot: '^src/domain/' },
    },
    {
      name: 'domain-imports-no-cycle',
      comment:
        'No file of src/domain reaches itself through its imports. Type-only imports count, because tsPreCompilationDeps is on. StoredLevel lives in level-definition.ts for this reason (#221).',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { circular: true },
    },
    {
      name: 'domain-folder-imports-no-subfolder',
      comment:
        'A file directly in a folder of src/domain, such as src/domain/level/, never imports a subfolder of that folder, such as level/fit/. A variant subfolder imports its shared part, so the reverse import closes a cycle between the two folders, and domain-imports-no-cycle cannot see it. Rotation lives in src/domain/level/, next to Coordinate, for this reason (#221).',
      severity: 'error',
      from: { path: '^src/domain/([^/]+)/[^/]+$' },
      to: { path: '^src/domain/$1/[^/]+/' },
    },
    {
      name: 'domain-aggregates-import-only-shared',
      comment:
        'A folder of src/domain, such as the aggregate folders level/, progress/ and user/, imports only itself and src/domain/shared/, and shared/ imports only itself. The class of 2026-11-13 designs each aggregate as if it ran on its own server, so one aggregate never sees the classes of another. A value that two aggregates use lives in shared/, and a contract that one aggregate needs from another is an interface of the folder that needs it, as PlayedLevel of progress/ is (#290).',
      severity: 'error',
      from: { path: '^src/domain/([^/]+)/' },
      to: { path: '^src/domain/', pathNot: ['^src/domain/$1/', '^src/domain/shared/'] },
    },
    {
      name: 'application-imports-only-domain',
      comment:
        'The application imports only src/domain and itself: no adapter, no infrastructure and no package such as @nestjs/*. Aspects are custom decorators, not Nest interceptors.',
      severity: 'error',
      from: { path: '^src/application/' },
      to: { pathNot: '^src/(application|domain)/' },
    },
    {
      name: 'only-aspects-import-logger-port',
      comment:
        'Only src/application/aspects imports the Logger port of src/application/ports/logger.ts. A use case holds no logger call: LoggingAspect writes every entry (statement §3.5, #219).',
      severity: 'error',
      from: { path: '^src/application/', pathNot: '^src/application/aspects/' },
      to: { path: '^src/application/ports/logger[.]ts$' },
    },
    {
      name: 'adapters-never-import-infrastructure',
      comment:
        'Adapters never import src/infrastructure. The infrastructure wires adapters, not the reverse.',
      severity: 'error',
      from: { path: '^src/adapters/' },
      to: { path: '^src/infrastructure/' },
    },
    {
      name: 'http-adapters-never-import-persistence',
      comment:
        'HTTP adapters never import src/adapters/persistence. A controller talks to use cases only, not to the database.',
      severity: 'error',
      from: { path: '^src/adapters/http/' },
      to: { path: '^src/adapters/persistence/' },
    },
    {
      name: 'http-adapters-never-import-player-progress',
      comment:
        'No file of src/adapters/http imports src/domain/progress/player-progress.ts. The progress use cases return the root behind ProgressView, which only delivers, so the border receives the parts and never sees recordScore() or recordLevel(). A cast that names the class would give the root back to a controller, and this rule stops it (#396). It does not stop a cast to a structural type that lists the methods.',
      severity: 'error',
      from: { path: '^src/adapters/http/' },
      to: { path: '^src/domain/progress/player-progress[.]ts$' },
    },
    {
      name: 'persistence-adapters-never-import-http',
      comment:
        'Persistence adapters never import src/adapters/http. A repository knows no request and no DTO.',
      severity: 'error',
      from: { path: '^src/adapters/persistence/' },
      to: { path: '^src/adapters/http/' },
    },
    {
      name: 'persistence-adapters-never-import-nest',
      comment:
        'Persistence adapters may import drizzle-orm but never @nestjs/*. The infrastructure binds them to Nest.',
      severity: 'error',
      from: { path: '^src/adapters/persistence/' },
      to: { path: '@nestjs/' },
    },
    {
      name: 'http-adapters-import-only-nest',
      comment:
        'HTTP adapters import only @nestjs/* among packages. A Node built-in is not a package.',
      severity: 'error',
      from: { path: '^src/adapters/http/' },
      to: { path: 'node_modules/', pathNot: 'node_modules/@nestjs/' },
    },
    {
      name: 'persistence-adapters-import-only-drizzle',
      comment:
        'Persistence adapters import only drizzle-orm among packages. persistence-adapters-never-import-nest reports @nestjs/*.',
      severity: 'error',
      from: { path: '^src/adapters/persistence/' },
      to: { path: 'node_modules/', pathNot: 'node_modules/(?:drizzle-orm|@nestjs)/' },
    },
    {
      name: 'jwt-adapters-import-only-nest-jwt',
      comment: 'JWT adapters import only @nestjs/jwt among packages.',
      severity: 'error',
      from: { path: '^src/adapters/jwt/' },
      to: { path: 'node_modules/', pathNot: 'node_modules/@nestjs/jwt/' },
    },
    {
      name: 'logging-adapters-import-only-nest-common',
      comment: 'Logging adapters import only @nestjs/common among packages.',
      severity: 'error',
      from: { path: '^src/adapters/logging/' },
      to: { path: 'node_modules/', pathNot: 'node_modules/@nestjs/common/' },
    },
    {
      name: 'crypto-adapters-import-only-node-crypto',
      comment:
        'Crypto adapters import only node:crypto among Node built-ins. other-adapters-import-no-package keeps every package out.',
      severity: 'error',
      from: { path: '^src/adapters/crypto/' },
      to: { dependencyTypes: ['core'], pathNot: '^crypto$' },
    },
    {
      name: 'clock-adapters-import-no-built-in',
      comment:
        'Clock adapters import no Node built-in: the system clock is a global of JavaScript. other-adapters-import-no-package keeps every package out.',
      severity: 'error',
      from: { path: '^src/adapters/clock/' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'other-adapters-import-no-package',
      comment:
        'Code of src/adapters outside the folders with a package rule (http/, persistence/, jwt/ and logging/) imports no package.',
      severity: 'error',
      from: {
        path: '^src/adapters/',
        pathNot: '^src/adapters/(?:http|persistence|jwt|logging)/',
      },
      to: { path: 'node_modules/' },
    },
    {
      name: 'infrastructure-imports-no-port',
      comment:
        'No file of src/infrastructure except app.module.ts imports src/application/ports/. A class that implements a port is an adapter of layer 3 (#212). AppModule imports the tokens and the types of the ports to bind them.',
      severity: 'error',
      from: {
        path: '^src/infrastructure/',
        pathNot: '^src/infrastructure/app[.]module[.]ts$',
      },
      to: { path: '^src/application/ports/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: join(__dirname, 'tsconfig.json') },
  },
};
