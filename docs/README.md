# Docs

This index lists the requirements, the design notes and the architecture documents of this repository. The HTTP API guide is Swagger at `/docs`, and the committed [openapi/openapi.json](../openapi/openapi.json) holds the same document.

- [REQUIREMENTS.md](REQUIREMENTS.md): the backend requirements in our own words, with the assumptions that shape the API.
- [level-format.md](level-format.md): the shared JSON level format of the app and the API (S3-02), with one complete Fit example and one complete Sort example.
- [architecture/layers.md](architecture/layers.md): the four Clean layers of the API and the place of each main component.
- [architecture/classes.md](architecture/classes.md): the class diagram per layer, the design patterns and the numbered design decisions.
- [architecture/patterns.md](architecture/patterns.md): every class of each design pattern, and the detail of the aspects.
- [architecture/flows.md](architecture/flows.md): how a use case crosses the four layers, as a class view and a sequence diagram.
- [architecture/extensibility.md](architecture/extensibility.md): the extensibility diagram, with the application core in the center and its extension points.
- [EXTENSIBILITY.md](EXTENSIBILITY.md): for each extension axis of that diagram, the class that a developer adds and the file that registers it.
- [DEVELOPMENT.md](DEVELOPMENT.md): the local setup in detail: the commands, the environment variables, the level editors, the rate limit and the database.
- [TESTING.md](TESTING.md): the shape of the tests, the doubles, the contract tests, the files with no unit test and the checks that only CI runs.
- [DEPLOY.md](DEPLOY.md): how the team publishes the API on Render with a Neon database: the first publication, the later updates, the rule for level versions and the limits of the free service.
- [DEPENDENCIES.md](DEPENDENCIES.md): one truthful reason per entry of the `dependencies` and `devDependencies` maps of `package.json`.
