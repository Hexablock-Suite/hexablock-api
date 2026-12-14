# Notes of the views

This page holds the notes of the architecture views, one section per view. The drawings are in [classes.md](classes.md), [flows.md](flows.md), [extensibility.md](extensibility.md) and [layers.md](layers.md).

## ad-1-progress-store

Image: [ad-1-progress-store.png](classes/views/ad-1-progress-store.png)

- Two tables hold the PlayerProgress aggregate (DS-5): progress, one row per userId and gameId, and level\_results, with userId, gameId, levelId, stars, moves and elapsedMs.
- DrizzleProgressRepository saves the whole aggregate in one transaction that locks its ProgressKey. ProgressRowMapper writes its progress row and level\_results rows.
- DrizzleLeaderboardReader implements both board readers (#218) and joins users for each username (#230).
- It filters, groups and adds no order; Standing.of() adds the totals up (decision 2).
- A MongoDB engine (§8) means new adapters here and no change in layer 2.
- Rule persistence-adapters-never-import-nest applies.
- The aggregate has no getter: the mapper receives its parts through PlayerProgressReceiver of layer 1, and builds it again from those parts with PlayerProgress.restore().
- The ProgressKey gives its userId and gameId through ProgressKeyReceiver: the repository builds its lock key and SQL filters from them, and the text of both stays as before (#107).
- LeaderboardEntry is a response type of layer 2 in src/application/ports/, with no tactical stereotype.
- Standing is a value object of layer 1.

## ad-2-level-store

Image: [ad-2-level-store.png](classes/views/ad-2-level-store.png)

- DrizzleLevelRepository is the adapter of the LevelRepository port over the levels table of DS-6 (API-FR-04).
- The levels table keeps one row per gameId and levelId, with order, version, topology and one JSON column for the typed section (DS-6).
- LevelRowMapper restores each row through the validator that LevelValidators finds for its gameId, so every level that it gives is valid.
- A row that no validator accepts is a broken row: list() gives it apart, findFor() gives no level for it, and update() passes it to the change as the broken state (#147).
- update() locks each level in one transaction, as the progress store does, and its change asks decideReplace() of the incoming level (#174).
- LevelRepository takes its four operations from its roles LevelLister, LevelHolder, LevelFinder and LevelUpdater, one per use case (Part 2, view 3; decision 23, #193).
- LevelRowMapper.toStoredLevel() builds the valid and the broken state of StoredLevel through its factories, and DrizzleLevelRepository builds the absent state (#293).

## ad-3-http

Image: [ad-3-http.png](classes/views/ad-3-http.png)

- Each controller holds the input ports of Part 2 as attributes. The Nest and Swagger decorators sit on these classes (API-FR-05).
- A protected route reads the token with the @BearerToken() decorator of bearer-token.ts and calls a port of protected-ports.ts with the token and the input that its mapper read.
- SessionAspect of layer 2 checks the token (decision 14, #331), on GET /v1/auth/me too: AuthController calls ProtectedGetCurrentUser (#471).
- LevelDtoMapper builds the common part; the validator of its gameId checks the section (Part 1, view 2).
- AuthDtoMapper (view 5) and the other DTO mappers translate between DTOs and entities. A controller turns a failed Result into an exception with its status.
- HttpErrorFilter builds the error body of API-FR-06 for every exception, each HttpException too.
- AuthDtoMapper builds the RegisterUserRequest and the LoginRequest that RegisterUser and Login take (Part 2, view 4, and the login slice).
- SessionAspect puts the user of the session in the UpdateLevelsRequest. AuthorizationAspect checks it inside UpdateLevels, and not-a-level-editor becomes a 403 (#180).

## ad-4-wiring

Image: [ad-4-wiring.png](classes/views/ad-4-wiring.png)

- AppModule is the composition root.
- Its compartment lists each binding, and the Nest container creates each adapter once from it and injects it into the use cases.
- This single-scope injection is the Singleton of §3.3.
- AppModule only names the adapter classes and never calls them, so the view draws no use line to them.
- AppModule binds the four Drizzle adapters with the DATABASE token of DatabaseModule.
- The view details three adapters; the compartment names the other bindings. node:crypto gives scrypt, so the hasher needs no new package.
- LoggingAspect wraps every use case (#170, #218, #219). Each chain reads from the outside in. Both board reader tokens alias one DrizzleLeaderboardReader.
- src/main.ts is only the bootstrap: it creates the Nest app from AppModule and starts the HTTP server. Every adapter of a port lives in layer 3 (#212).
- readLevelEditors() reads LEVEL\_EDITOR\_IDS next to readJwtSecret(), and AppModule gives that LevelEditors to AuthorizationAspect; an empty list lets no one update (#145).
- AuthorizationAspect sits inside SessionAspect on UPDATE\_LEVELS, so the log sees each rejected attempt to update the levels (#180).
- SessionAspect gets AUTHENTICATE\_TOKEN and a request builder, requestOfSessionUser() or requestAsRead(), on each protected chain (#331), GET\_CURRENT\_USER too (#471).

## ad-5-http-mappers

Image: [ad-5-http-mappers.png](classes/views/ad-5-http-mappers.png)

- The controllers hold no translation code.
- These mappers translate between DTOs and entities, as the row mappers do for persistence (views 3.1, 3.2).
- AuthDtoMapper builds the domain values of the account requests, from a Username and a Password to the two attempts of sign-in, and writes the rule messages (#105, #332).
- ProgressDtoMapper builds the domain values of a request. toDto() takes the ProgressView, which only delivers, and receives its parts through PlayerProgressReceiver (#396).
- LevelDtoMapper keeps the section as it arrives; the validator of the gameId checks it in the use case. toLevelsDto() writes the LevelsDto, with unavailable for broken rows (#147).
- A failed Result becomes the lines of the API-FR-06 body through toDetails() or toProblemDetails(); the controller picks the status (#215).
- The mappers hold no state.
- LeaderboardDtoMapper builds the GameId or the LevelBoardQuery of each board port (#218), and receives the Score, the LevelResult or the four totals of a Standing to build each row (#83).
- A mapper gives an input that it cannot read as a failed Result, InvalidInput, and takes no userId: SessionAspect adds the user of the session (#331).

## domain-1-progress

Image: [domain-1-progress.png](classes/views/domain-1-progress.png)

- PlayerProgress is the aggregate root, one per ProgressKey: a userId and a gameId. It keeps the level results of its game, and recordLevel() is the only way to add one.
- ProgressRepository saves the whole aggregate; its adapter splits it into the progress and level\_results tables (DS-5). recordLevel() keeps the best result of a level (DS-4).
- recordScore() keeps the highest Score, as Score.isHigherThan() tells. GameId is an open value: hexa-lines, hexa-fit, hexa-sort and hexa-merge.
- updatedAt is the SyncInstant of the last sync: the use case passes it from the Clock port, each record takes it, and isLaterThan() keeps updatedAt from moving back (decision 3).
- PlayerProgress refers to User by id: its ProgressKey holds a UserId, not a User. View 3 draws User and its values, and view 4 draws the values of LevelResult.
- PlayerProgress has no getter: deliverTo() gives its parts to a PlayerProgressReceiver of the border, and restore() builds it again from those parts. Part 3, view 1, draws the receiver.
- GameId, Score, SyncInstant and UserId keep their value private (decision 15): deliverTo() delivers it to layers 3 and 4. Each factory returns a Result with the code of a broken rule.
- ProgressKey holds the UserId and the GameId of a progress (#107). of() takes both built and returns the key itself (#148); deliverTo() gives both to a ProgressKeyReceiver.
- LevelResult keeps its four values private: of() takes the four value objects built by layer 3, and deliverTo() gives all four to a LevelResultReceiver in one call.
- LevelResult.standing() builds the Standing of its one level from its own parts with Standing.ofLevel(), so no part leaves the result and no read of a part exists (#396).
- Standing holds the totals of a player in one game. isBetterThan() ranks more stars, then more levels completed, then fewer moves, then less time (S3-03).
- Standing.of() takes CompletedLevel values and folds the standing() of each with plus(), which adds the four totals of two standings (#330, #396).
- LevelResult fits CompletedLevel with no declaration, so standing.ts imports no LevelResult and the imports have no cycle. LevelsCompleted adds with one() and plus().
- LeaderboardEntry is a response type of layer 2 with no rule of its own. TResult is LevelResult on a level board, Score for Lines and Merge, and Standing for Fit and Sort.
- GlobalBoardReader and LevelBoardReader only filter. Standing.of() adds the results of each player up, and the two leaderboard use cases order the entries (decision 2, #218, #330).
- It is an alias of BoardEntry\<TResult\> of the domain (#213), which holds the UserId, the Username (#230) and the result, so no line starts at the alias (#224).
- ProgressRepository finds the aggregate with find(key: ProgressKey) and changes it with update(key: ProgressKey, change: ProgressChange) (#107).
- BoardEntry is the entry of a board: it keeps the player, the name of the account and the value in private fields. of() takes the three built, isBetterThan() and comesBeforeByUser() give the order of the board, and deliverTo() gives the three values to a BoardEntryReceiver of the border (#293).
- Rankable\<T\> is the one operation that a board asks of a value: isBetterThan(). BoardEntry and RankedBoard bound T by it, and the alias bounds TResult by it (#409).
- LevelResult, Score and Standing satisfy it by their shape, with no implements clause, so the view draws no line from them.

## domain-2-levels

Image: [domain-2-levels.png](classes/views/domain-2-levels.png)

- A level is born valid. LevelValidators picks the validator of the gameId outside any level, its sectionOf() creates the section, and the section checks its own shape and holds its rules.
- LevelDefinition.of() builds no level without a valid section, so AnyLevel is gone.
- Each level is one aggregate, with the gameId and the levelId as its identity (decision 4).
- LevelValidators finds a validator with GameId.equals(), never with a Map (decision 5).
- A game with no entry, as Lines and Merge, gives game-without-levels.
- View 1.5 details LevelOrder, LevelVersion, TopologyId, Coordinate and Rotation.
- FitLevelValidator finds the Topology of the level in Topologies with TopologyId.equals(), never with a Map, and FitSection checks A5 on it (decision 6).
- A topology with no entry gives unknown-topology. decideReplace(stored) decides the version rule of S3-10 over the stored state (#174). docs/level-format.md gives the shared level format.
- Topology holds, turns and moves a cell.
- A triangle move keeps the orientation of the cell (#229).
- A new topology adds one class and one entry of Topologies.
- Topology turns a cell by a Rotation, a value object of src/domain/level/, so no shared file of the level imports level/fit/ (#221).
- LevelDefinition holds a section of type TSection, so its use arrow goes to LevelSection, the bound of TSection.
- FitSection and SortSection implement LevelSection (#224).
- StoredLevel is the stored state of one level.
- Its factories build the three states, and replaceWith(incoming) runs the version rule of S3-10 (#293).
- AbsentStoredLevel takes the incoming copy.
- ValidStoredLevel asks the stored copy: a lower version gives older-version, and an equal version with other content gives changed-content (#305).
- BrokenStoredLevel compares the stored version alone, when it holds a valid one, because it has no content to repeat.

## domain-3-user

Image: [domain-3-user.png](classes/views/domain-3-user.png)

- User is an aggregate root (decision 16): an account signs in only with its own credentials.
- Two users are the same user when they have the same UserId.
- Its three fields are private value objects, equal by value.
- The constructor is private: register() creates a new user, and restore() builds a stored one again. deliverTo() gives the three values to a UserReceiver, and restore() takes them back.
- Only the border receives them: UserRowMapper for the row, JwtTokenIssuer for the token subject. passwordMatches() passes the hash of the user to a PasswordVerifier, so no use case reads the hash.
- PasswordVerifier is an interface of the domain.
- The PasswordHasher port of layer 2 extends it (Part 2, view 4), and its adapter does the check.
- Username.key is the name in lower case; collidesWith() tells if two names have the same key (#100).
- Username and Password check their own limits in create().
- Password is the plain text that a new user chooses.
- AuthDtoMapper creates it, and RegisterUseCase hashes it through PasswordHasher, and User keeps only the PasswordHash.
- PasswordAttempt is the text that a player types at sign-in: it has no length rule, so a wrong password of any length costs one check.
- Sign-in asks isLongerThanAnyPassword() before any hash work.
- Its text is an ECMAScript private field, so no log and no JSON shows it.
- Each value is private (decision 15): deliverTo() and deliverKeyTo() deliver it to a mapper, a repository or an adapter.
- No operation returns it.
- Each factory returns a Result with the code of a broken rule; PasswordAttempt.of() cannot fail, so it returns the value itself.
- Each length limit is a Range\<CharacterCount\> (#99): USERNAME\_LENGTH (3 to 32) and PASSWORD\_LENGTH (8 to 128).
- The bound class binds T of the template Range\<T\> to CharacterCount.
- Range\<T\> asks its values isAfter() and equals() of Ordered\<T\>, which CharacterCount implements, so no number order crosses the range.
- Range.of() takes only the two bounds.
- CharacterCount counts code points, so an emoji is one character.
- Username, Password and PasswordAttempt count their text with CharacterCount.ofText(); the view draws no line for it.
- No use line joins Range and CharacterCount: range.ts does not import CharacterCount, and the «bind» caption names it as the type argument of T (#224).
- UsernameAttempt is the text that a player types as the username at sign-in (#332).
- It can break the rule of Username, so its factory cannot fail either. toUsername() asks Username.create(), the one home of the rule, and LoginUseCase answers invalid-credentials for a broken one.

## domain-4-level-result

Image: [domain-4-level-result.png](classes/views/domain-4-level-result.png)

- LevelResult is the result of one level. Its four attributes are private value objects: each one checks its own rule in its factory method, which returns a Result, and is equal by value.
- An adapter of layer 3 builds the four values, so a failed Result stops there, and LevelResult.of() takes them built. LevelId is a non-blank text.
- Stars, Moves and ElapsedTime are non-negative whole numbers, and ElapsedTime counts milliseconds. isBetterThan() holds the order of DS-4: it asks Stars.isMoreThan(), then Moves.isFewerThan(), then ElapsedTime.isShorterThan().
- A full tie is not better.
- PlayerProgress finds the stored result of a level with isForSameLevelAs(), which compares the two LevelId values.
- Each value is private (decision 15): deliverTo() delivers it to a receiver, and no operation returns it.
- LevelResult.deliverTo() gives its four values to a LevelResultReceiver in one call.
- Only the adapters of layer 3 receive a value: the rows and the JSON bodies keep text and numbers.
- isPlayOf() asks a PlayedLevel isIdentifiedBy() with the GameId of the sync and the LevelId of the result, and isWithinStarsOf() asks it mostStars() (DS-6, #290).
- PlayedLevel is an interface of the progress that LevelDefinition fits with no import, so the level reads no LevelResult. The view draws no line for its LevelId and Stars.

## domain-5-level-values

Image: [domain-5-level-values.png](classes/views/domain-5-level-values.png)

- LevelDefinition is the aggregate root of one level.
- Its common part holds value objects.
- Each one checks its own rule in a factory method that returns a Result, never an exception, and each one is equal by value.
- LevelOrder and LevelVersion are whole numbers of 1 or more, and TopologyId is an open lowercase slug (decision 6).
- LevelVersion.isOlderThan() serves DS-11 and the version rule of S3-10.
- A Coordinate is a list of whole numbers that the topology reads: \[q, r\] on hex.
- GameId and LevelId are the identity of the level (views 1.1 and 1.4), and view 1.2 details of().
- Each value is private: deliverTo() delivers it to a receiver of layer 3, and no operation returns it.
- The level JSON keeps numbers and text (docs/level-format.md).
- A Rotation counts the steps of a topology, never degrees (A5). The Topology of view 1.2 turns a cell by it, and each Placement of the FitSection witness holds one. So Rotation lives next to Coordinate in src/domain/level/, not in level/fit/ (#221).
- View 1.2 draws how the root holds its section: a use arrow to LevelSection, the bound of TSection, which FitSection implements (#224).
- Each factory of this view returns a Result of LevelProblem, the code of the rule that its datum breaks.
- A client sees 18 of its codes through PUT /v1/levels: the first two columns, in the order of the 400 answer. older-version and changed-content come from the version rule of S3-10, and repeated-level from a batch that holds one level twice (#305).
- The last column lists the part codes, which the section turns into the code of its field.
- LevelsController lists the 18 client codes (#470).

## flow-1-sync-progress

Image: [flow-1-sync-progress.png](classes/views/flow-1-sync-progress.png)

- One POST request crosses the layers from the top down.
- SessionAspect checks the bearer token through the AuthenticateToken input port (Part 2, view 4).
- ProgressController asks ProgressDtoMapper for the SyncProgressInput of the sync and calls ProtectedSyncProgress with it and the token.
- SyncProgressUseCase runs one ProgressRepository.update() under a lock: it reads the SyncInstant from Clock, records the score and each LevelResult at that instant, and the adapter saves the whole aggregate (DS-5). updatedAt never moves back.
- ProgressDtoMapper builds the GameId, the Score and each LevelResult: each factory returns a Result, and a failed one gives the 400 message of its rule.
- SessionAspect adds the userId of the session (#331), and flows.md has the sequence diagram. toDto() takes the ProgressView and receives the parts of the progress through deliverTo(); the view draws no extra line for them or for the call.
- SyncProgressUseCase joins the userId and the gameId of the request in a ProgressKey (#107): the key of update() and of the PlayerProgress that start() creates.
- AuthenticateToken binds UseCase\<SessionToken, Result\<UserId, TokenProblem\>\>, as SyncProgress binds UseCase (decision 7), and TokenProblem is { kind: 'invalid-token' } (#104).
- SyncProgressUseCase also reads the levels of all results in one LevelFinder.findFor() call and checks the stars of each result against its level (DS-6, #135, #171, #217); view 2.2 draws LevelFinder, a role of LevelRepository (#193).

## flow-2-login

Image: [flow-2-login.png](classes/views/flow-2-login.png)

- One sign-in request crosses the layers from the top down. The sign-in route needs no session, because the player has no token yet (API-FR-01).
- AuthController asks AuthDtoMapper for a LoginRequest: a UsernameAttempt and a PasswordAttempt that the mapper builds from the body (#105).
- AuthController calls the Login input port. LoginUseCase asks the username attempt for the Username with toUsername().
- A name that breaks its rule, or a password attempt that isLongerThanAnyPassword(), gets the 401 of a wrong password before any port call (#332).
- Then it finds the User by username through UserRepository and asks it passwordMatches() with the attempt and the PasswordHasher port.
- The User passes the attempt and its own hash to verify(), so the use case reads no field of the User.
- PasswordVerifier is an interface of the domain; PasswordHasher extends it, so verify() shows only there (decision 16).
- Then the use case gives the User to TokenIssuer.issue(), and JwtTokenIssuer receives the id that the User delivers.
- The use case holds only the three ports; AppModule binds them to the three adapters (Part 3, views 2 and 4).
- The register attribute serves RegisterUseCase, and currentUser serves GET /v1/auth/me («Other use cases» in flows.md).
- A wrong password gives a failed Result.
- findByUsername() also returns a User, issue() takes one, and passwordMatches() and verify() take the PasswordAttempt; the view draws no extra line for them.
- View 3 of Part 1 draws the UserReceiver of the delivery and the lines of the PasswordAttempt. The sequence diagram of this use case is in flows.md.
- Login binds UseCase\<LoginRequest, Result\<SessionToken, LoginProblem\>\> (decision 7), and LoginProblem is { kind: 'invalid-credentials' } for a broken or unknown username and a wrong password (#104, #332).
- The dashed Aggregate frame marks the boundary of User. View 3 of Part 1 draws its members.

## flow-3-update-levels

Image: [flow-3-update-levels.png](classes/views/flow-3-update-levels.png)

- One update request crosses layers 3, 2 and 1. SessionAspect checks the bearer token through the AuthenticateToken input port (Part 2, view 4).
- LevelDtoMapper reads the body: the common part of each level as domain values and the section as it arrives. SessionAspect adds the userId (#331).
- UpdateLevelsUseCase asks LevelValidators to check every level.
- The domain service finds the validator of the gameId with GameId.equals(), its sectionOf() creates the section, the section checks its own shape and holds its rules, and LevelValidators creates the level with LevelDefinition.of() (decisions 4 and 5).
- The use case checks every level before the first save, so a level that fails its check leaves the stored levels unchanged (API-FR-04); each change asks decideReplace() of the incoming level (S3-10, #174).
- Layer 4 adds no class here: AppModule fills LevelValidators and binds the port.
- The getLevels attribute serves GetLevelsUseCase («Other use cases» in flows.md).
- A LevelDefinition is a valid level whose section type only its validator knows. DrizzleLevelRepository saves one level per transaction and restores each row through LevelValidators (view 3.2).
- FitLevelValidator finds the Topology of the level in Topologies with TopologyId.equals(), and FitSection checks A5 on it (decision 6).
- AuthenticateToken binds UseCase\<SessionToken, Result\<UserId, TokenProblem\>\>, as UpdateLevels binds UseCase (decision 7), and TokenProblem is { kind: 'invalid-token' } (#104).
- The dashed Aggregate frame marks the boundary of LevelDefinition. Views 2 and 5 of Part 1 draw its members; view 5 draws Coordinate, one cell of a FitSection.
- FitSection and SortSection are value objects of the aggregate of LevelDefinition: the root holds one of them as its section.
- LevelValidator and its validators (FitLevelValidator, SortLevelValidator) form a Factory Method.
- AppModule binds UPDATE\_LEVELS to LoggingAspect(SessionAspect(AuthorizationAspect(UpdateLevelsUseCase))) (#180, #331, decision 18).
- An account outside LevelEditors gets not-a-level-editor before the use case runs, and LevelsController answers 403; a malformed body of a valid session gets the 400 of LevelDtoMapper first.
- DrizzleLevelRepository implements LevelRepository, which extends one role per use case; UpdateLevelsUseCase holds only LevelUpdater, and view 2.3 draws all four (decision 23, #193).
- The stored state decides the version rule through replaceWith(): a lower version gives older-version, and an equal version with other content gives changed-content (S3-10, #293, #305).
- A batch that holds one level twice gives repeated-level to each entry after the first, and no level of that batch is saved (API-FR-04, #305).

## uc-1-contract

Image: [uc-1-contract.png](classes/views/uc-1-contract.png)

- Each input port of layers.md binds UseCase, so one aspect class wraps any use case (§3.5, A2).
- The aspects sit in layer 2 (Q12).
- SyncProgress stands for the ten input ports: RegisterUser, Login, AuthenticateToken, GetCurrentUser (#471), SyncProgress, GetProgress, GetGlobalLeaderboard, GetLevelLeaderboard, GetLevels and UpdateLevels.
- LoggingAspect writes a typed entry to the Logger port, and NestLogger in layer 3 implements it and writes the text (decision 10).
- LoggingAspect reads the Stopwatch port before and after each call, and the one entry of the call carries elapsedMs, its duration (#181).
- SyncProgress returns a Result with the ProgressView, which only delivers the progress, and ProgressDtoMapper in layer 3 turns it into the response DTO (Part 3, view 5).
- GetLevels returns Result\<ListedLevels, never\> and UpdateLevels Result\<void, UpdateLevelsError\>; AppModule wraps both in LoggingAspect (#81, #219).
- GetGlobalLeaderboard binds UseCase with TRequest → GameId and TResponse → Result\<GlobalLeaderboard, never\>.
- GetLevelLeaderboard binds it with TRequest → LevelBoardQuery and TResponse → Result\<LevelLeaderboard, UnknownLevel\>.
- AppModule wraps both in LoggingAspect (#83, #218).
- LevelsController and LeaderboardController call these four ports, three through SessionAspect, and LevelDtoMapper and LeaderboardDtoMapper translate their DTOs (Part 3, views 3 and 5).
- LoggingAspect asks TError for a kind, and every problem type has one: LoginProblem is { kind: 'invalid-credentials' } and TokenProblem { kind: 'invalid-token' } (#104).
- UseCase is the contract that every input port binds.
- The aspects of the Decorator plate wrap it.
- AuthorizationAspect (Part 2, view 3) lets only a level editor reach UpdateLevels.
- AppModule puts it inside SessionAspect, which LoggingAspect wraps (#180).
- SessionAspect lets only a call with an active session reach SyncProgress, GetProgress, both leaderboards and UpdateLevels (SES-06, #331).
- It changes the type of the request, so it extends no aspect class.
- LoggingAspect wraps it and logs each rejected call (decision 14).

## uc-2-progress

Image: [uc-2-progress.png](classes/views/uc-2-progress.png)

- The ports live in src/application (Q10, class of 2026-10-30).
- Part 3, views 1 and 4, implements them.
- One sync loads the PlayerProgress aggregate, records the score and each level result, and saves the whole aggregate (DS-5).
- The use case reads the Clock instant inside ProgressRepository.update(), under a lock per ProgressKey, and passes it to the domain.
- GlobalBoardReader and LevelBoardReader only filter: Standing.of() adds the results of each player up, and RankedBoard of the domain ranks the entries with the comparisons of the domain: LevelResult.isBetterThan() (DS-4), Score.isHigherThan() and Standing.isBetterThan() (S3-03).
- The use cases build no order, and the adapter adds none.
- Each row gets a rank: 1 plus the entries that are strictly better.
- A full tie shares the rank, and the next rank skips: 1, 1, 3 (#83).
- Each progress use case joins the userId and the gameId of its request in a ProgressKey value object of layer 1 (#107), the key of find() and update().
- Both progress use cases return the progress behind ProgressView (decision 12, #396).
- It has deliverTo() and no field, so only the border receives the parts of a progress.
- Each board has its own input port and its own reader port (#218).
- Only GetLevelLeaderboard fails: UnknownLevel, when the definitions do not hold the level (#146).
- In layer 3, LeaderboardController calls each port from its own route, and LeaderboardDtoMapper builds each request and each DTO (Part 3, views 3 and 5).
- LeaderboardEntry is a response type of layer 2 in src/application/ports/, with no tactical stereotype (Part 1, view 1).
- LevelFinder and LevelHolder are two of the four roles of LevelRepository, the one repository of the LevelDefinition aggregate, which view 2.3 draws (decision 23, #193).

## uc-3-levels

Image: [uc-3-levels.png](classes/views/uc-3-levels.png)

- UpdateLevelsUseCase checks every level before it saves any. A level that fails its check, such as a Fit level that fails A5, leaves the stored levels unchanged (API-FR-04).
- It returns InvalidLevels in a failed Result, never as an exception: one problem per broken level, with its gameId and levelId. LevelsController turns it into a 400 (API-FR-06).
- Q4 (#145, #180): AuthorizationAspect wraps UpdateLevels and lets only a user id in LevelEditors reach it; an empty list lets no one. Another account gets not-a-level-editor.
- LevelUpdater.update() saves one level per transaction, under a lock of its gameId and levelId.
- Its LevelChange gets the stored level, absent, valid or broken (#147), and the incoming level runs decideReplace(), the version rule of S3-10 (#174).
- In layer 3, LevelDtoMapper builds the levels of the UpdateLevelsRequest (Part 3, view 5), SessionAspect adds the UserId, and LevelRowMapper restores each stored row (Part 3, view 2).
- LevelRepository is the one repository of the LevelDefinition aggregate. It extends one role per use case, so no use case sees an operation it does not call (decision 23, #193).
- The stored state decides through replaceWith(): a lower version gives older-version, and an equal version with other content gives changed-content (#293, #305).
- A batch that holds one level twice gives repeated-level to each entry after the first, and no level of that batch is saved (API-FR-04, #305).

## uc-4-account

Image: [uc-4-account.png](classes/views/uc-4-account.png)

- The port names say what the use case asks for, not how it travels, so no port couples a use case to a technology.
- SessionAspect calls the AuthenticateToken input port and never TokenIssuer (decision 14, #331). A null from verify() becomes a failed Result; a token whose user exists() does not find gets the same failure (#137). The border turns it into a 401. Part 3, view 4, implements the two driver ports.
- PasswordHasher carries domain types (decision 15): hash() takes a Password and gives a PasswordHash.
- It extends PasswordVerifier, an interface of layer 1, which gives it verify(attempt, hash) (decision 16).
- LoginUseCase passes the port to User.passwordMatches(), and RegisterUseCase builds the user with User.register().
- No use case reads a part of the User: TokenIssuer.issue() takes the User, and its adapter receives the id that the User delivers.
- The typed password is a PasswordAttempt (Part 1, view 3).
- Each lollipop is an input port that binds UseCase (Part 2, view 1), for example Login = UseCase\<LoginRequest, Result\<SessionToken, LoginProblem\>\>.
- Each problem has a kind, so LoggingAspect can wrap each port: LoginProblem is { kind: 'invalid-credentials' } and TokenProblem { kind: 'invalid-token' } (#104).
- Each request carries domain values that AuthDtoMapper builds (#105): RegisterUserRequest a Username and a Password, LoginRequest a UsernameAttempt and a PasswordAttempt.
- At sign-up, a broken value stops in the mapper; at sign-in, LoginUseCase answers for it (#332). So no use case takes a primitive, and RegisterProblem is only { kind: 'username-taken' }.
- GetCurrentUserUseCase holds no port: SessionAspect wraps it on GET /v1/auth/me and gives it the user that the token check found, so the controller decides no session failure (#471).

## seq-1-sync-progress

Image: [seq-1-sync-progress.png](flows/views/seq-1-sync-progress.png)

- Time runs down.
- Each header names the layer of its class, in the zone colors of layers.md.
- A call through a port names the port, for example ProgressRepository.update(): SyncProgressUseCase holds only the port, and AppModule binds it to DrizzleProgressRepository.
- The use case never calls an outer layer by name. flows.md holds the class view of this use case with the same names.
- SessionAspect checks the session first (#331): then a bad body gets the 400 of API-FR-06.
- The route is POST /v1/progress, and a success answers 200.
- The use case creates the ProgressKey of the userId and the gameId of the request (#107). update() takes it, and so does the PlayerProgress that start() creates.
- update() runs the change of the use case under a lock of the key, in one transaction, so two overlapping syncs of one key run one after the other and lose no level result.
- The key is a ProgressKey that holds the userId and the gameId, so this one update(key, change) call is the update(userId, gameId, change) call of the diagrams task (#22), with the identity type of #107. It replaces find() and save().
- Before update(), the use case reads the levels of all results in one call of LevelFinder.findFor() (#217).
- It checks the results in order, and the first one that fails a check gives its refusal: unknown-level with no valid level, or too-many-stars with more stars than its level has star thresholds (DS-6, #135).
- Both end with a 400 and save nothing.

## seq-2-login

Image: [seq-2-login.png](flows/views/seq-2-login.png)

- Time runs down.
- Each header names the layer of its class, in the zone colors of layers.md.
- A call through a port names the port, for example PasswordHasher.verify(): LoginUseCase holds only the port, and AppModule binds it to ScryptPasswordHasher.
- The use case never calls an outer layer by name. flows.md holds the class view of this use case with the same names.
- The sign-in route needs no session, because the player has no token yet.
- A failure is a Result with LoginProblem (#104), and AuthController answers it with 401 at POST /v1/auth/login.
- The User of layer 1 checks the password itself. LoginUseCase asks passwordMatches(attempt, hasher), and the User passes its own hash to PasswordVerifier.verify(), the interface of layer 1 that the PasswordHasher port extends. So the use case reads no field of the User (decision 16).
- An unknown username costs the same one check, against a dummy hash, and never matches. So the answer time does not tell which usernames exist.
- TokenIssuer.issue() takes the User, and JwtTokenIssuer receives the id that it delivers. The typed password is a PasswordAttempt (#98): AuthDtoMapper builds it and the UsernameAttempt of the LoginRequest (#105, #332). LoginUseCase fails a username that breaks its rule before any port call.
- It fails a text longer than any password in the same way. The view draws neither the call to the mapper nor these two checks.

## seq-3-update-levels

Image: [seq-3-update-levels.png](flows/views/seq-3-update-levels.png)

- Time runs down.
- Each header names the layer of its class, in the zone colors of layers.md.
- A call through a port names the port, for example LevelUpdater.update(): UpdateLevelsUseCase holds only LevelUpdater, its role of the LevelRepository port (#193), and AppModule binds that port to DrizzleLevelRepository.
- The LevelValidator lifeline is the validator that LevelValidators finds with GameId.equals() for the gameId of the level: FitLevelValidator or SortLevelValidator.
- It creates the section, the section checks its own shape and holds its rules, and LevelValidators builds the level with LevelDefinition.of(), so no unchecked level exists.
- The use case saves nothing while any level has a problem (API-FR-04). Then it calls update() once per level, and each level is saved in its own transaction (#80).
- A lower version fails in update() with older-version, and the 400 lists it. flows.md holds the class view with the same names and the routes.
- LevelDtoMapper builds the LevelOrder and the LevelVersion of each level, and FitSection.of() builds one Coordinate per cell. Part 1, view 5 draws these value objects.
- GetLevels has no sequence of its own: GetLevelsUseCase only calls LevelLister.list() («Other use cases» in flows.md).
- LevelDefinition is an «entity» and the «aggregate root» of one level, and it keeps its fields private. FitSection and SortSection are value objects.
- LevelValidator and its validators (FitLevelValidator, SortLevelValidator) form a Factory Method.
- AuthorizationAspect checks the UserId of the request before the use case runs; an account outside LevelEditors gets a 403, and the API saves nothing (#145, #180, decision 18).
- SessionAspect checks the session first (#331), then a malformed body gets a 400. LoggingAspect wraps SessionAspect and is not drawn (Part 3, view 4).

## ext-1-overview

Image: [ext-1-overview.png](extensibility/views/ext-1-overview.png)

- The application core sits in the center: UseCase, the ten use cases and the ports they own (Q10).
- Each plate is one extension axis, and a new member of an axis is one more class in its plate.
- No line starts or ends on a plate.
- Every arrow from layer 3 points to the core, so a new class of layer 3 leaves the core unchanged.
- Each driver and each Drizzle adapter has one line for each port that it implements (#218).
- A box with a plural name lists classes that all have its relation: every listed controller holds 2 or 3 input ports, and every listed use case implements its input port, which binds UseCase.
- Views 2.2 to 2.4 draw the other ports.
- UseCase is the contract that every input port binds. UpdateLevelsUseCase holds LevelUpdater as levels, the role of LevelRepository that it calls (#193).
- The core points inward to layer 1 only through LevelValidators, which UpdateLevelsUseCase holds.
- A new variant with level files adds its section, its validator, one levelValidators() entry and one section DTO in level.dto.ts.
- The use cases, the aggregate and the ports do not change; a section rule of its own adds a code to LevelProblem and LevelsController.
- Grey box: the Fill validator, an extension (§3.1).
- The scenario images add the declared MongoDB adapters and a second transport.
- LeaderboardController calls GetGlobalLeaderboard and GetLevelLeaderboard, one for each route, and LeaderboardDtoMapper builds each request and answer (decision 12, #83, #218).
- LevelDtoMapper translates the level bodies of LevelsController (view 3.5).
- LevelRepository extends LevelLister, LevelHolder, LevelFinder and LevelUpdater, one role per use case, with list(), holds(), findFor() and update() (view 2.3, #193).
- The dashed Aggregate frame marks the boundary of LevelDefinition. LevelDefinition keeps its fields private, and views 1.2 and 1.5 draw its members.
- LevelDefinition holds a LevelOrder, a LevelVersion and a section. FitSection and SortSection are value objects, and FitSection holds Coordinate values.
- GlobalBoardReader and LevelBoardReader give LeaderboardEntry rows. LeaderboardEntry is a response type of layer 2, with no tactical stereotype (views 1.1 and 2.2).
- The global board of Fit and Sort ranks the Standing of each player. Standing is a value object of layer 1.
- Each protected port is UseCase over a SessionRequest, and SessionAspect implements all six: it checks the session, then calls the use case that it wraps (#331, view 2.1). HealthController holds no input port, so the box of the controllers leaves it out.
- Red boxes are the extension points: the interfaces that a new adapter, a new variant, a new topology or a new use case implements.
- They are UseCase, the five driver ports that the view draws, the five output ports, LevelValidator and Topology.
- A new adapter implements a port, and a new variant implements LevelValidator.
- The sixth driver port, UserIdGenerator, has no box here: the ring view of the layers draws it, and the table of extension points in extensibility.md lists it.
- A new topology implements Topology and adds one entry of Topologies, which holds one Topology for each topologyId (entries 0..\*). FitLevelValidator finds it there (view 2).
- Fit and Sort have level files, so each has a section type and a validator (API-FR-04). Lines and Merge have none: a game like them adds no class, because GameId is an open value object, and LevelValidators.check() gives game-without-levels for a game with no entry.

## ext-2-new-variant

Image: [ext-2-new-variant.png](extensibility/views/ext-2-new-variant.png)

- A new variant with level files adds one section type, one validator and one entry for its gameId in the composition root (decision 5). LevelDefinition, LevelValidators, GameId, the mappers, LevelDto, the use cases and the levels table do not change: the table keeps the section in one JSON column.
- The section type checks its own shape and holds its rules, and the validator only creates it. LevelValidators finds a validator with GameId.equals(), never a Map.
- FillSection and FillLevelValidator are placeholders for «Hexa Fill: pintar celdas con restricciones» (§3.1). Lines and Merge have no level files (API-FR-04).
- A cell is a Coordinate value object, and topology says how to read it, so a square, triangular or 3D level needs no new schema (decision 6).
- FitLevelValidator finds the Topology of the level in Topologies with TopologyId.equals(). A new topology adds one Topology class and one entry of Topologies.
