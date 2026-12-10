# Shared level format

Status: proposal for team review of 2026-11-15, confirmed on 2026-11-16 on [#76](https://github.com/Hexablock-Suite/hexablock-api/issues/76). It codes decision S3-02, option A: one JSON level format for the app and the API.

This page is the one source of the level format. The API reads it for the level update and stores it ([#77](https://github.com/Hexablock-Suite/hexablock-api/issues/77) to [#81](https://github.com/Hexablock-Suite/hexablock-api/issues/81)). The app writes its bundled level files in it and reads the levels of the API in it ([hexablock-app#166](https://github.com/Hexablock-Suite/hexablock-app/issues/166), [hexablock-app#167](https://github.com/Hexablock-Suite/hexablock-app/issues/167)). The two complete examples at the end are the fixtures of the level tests of both repositories: `test/support/level-format.ts` reads them from this file. IDs such as DS-6, DS-11 and A5 refer to [`REQUIREMENTS.md`](REQUIREMENTS.md). Decision 4 of [`architecture/classes.md`](architecture/classes.md) names this page.

## One level

A level is one JSON object with a common part and a typed section (DS-6). The common part is the same for every game. The `gameId` says which section the level holds. Lines and Merge have no level files (API-FR-04), so only `hexa-fit` and `hexa-sort` have a section today.

| Field      | JSON type   | Rule                                                                                                                               | Domain value                  |
| ---------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `gameId`   | string      | A lowercase slug of 1 to 64 characters: `hexa-fit` or `hexa-sort`. Another game has no section, so the API rejects it.             | `GameId`                      |
| `levelId`  | string      | A non-blank text of 1 to 64 characters with no control character (U+0000 to U+001F, U+007F), unique in its game, such as `fit-01`. | `LevelId`                     |
| `order`    | number      | A whole number of 1 or more: the place of the level in the list of its game. The first level has 1.                                | `LevelOrder`                  |
| `version`  | number      | A whole number of 1 or more. The first copy has 1. A change that must reach the players raises it.                                 | `LevelVersion`                |
| `topology` | string      | A lowercase slug that names how to read the coordinates: `hex`, `square` or `triangle`.                                            | `TopologyId`                  |
| `section`  | JSON object | The section of the game: the Fit section or the Sort section below.                                                                | `FitSection` or `SortSection` |

The level object holds exactly these six fields. The `gameId` and the `levelId` are the identity of a level: two copies of one level have the same `gameId` and `levelId`. DS-11 decides which copy wins in the app: the higher `version`, and the bundled copy when the versions are equal. S3-10 decides what the API accepts: it rejects a copy with a lower `version` than the stored copy, and it accepts a higher one. It accepts an equal `version` only when the copy repeats the stored content, the `order`, the `topology` and the `section`; an equal `version` with other content gets `changed-content` ([#305](https://github.com/Hexablock-Suite/hexablock-api/issues/305)). The API also rejects a `gameId` and `levelId` that two entries of one update batch hold, with `repeated-level`, and saves no level of that batch. The API checks no more than that, but a new version of a level keeps at least as many star thresholds: see «Level versions» in the section [Deploy](../README.md#deploy) of the README.

## Coordinates

A coordinate is a JSON list of whole numbers, such as `[2, 1]`. The `topology` of the level says how to read it, so a square, triangular or 3D level needs no new format (decision 6 of [`architecture/classes.md`](architecture/classes.md)).

- `hex`: the list is `[q, r]`, in axial coordinates. The third cube value is `s = -q - r`. A list of another length is not a hex cell, so its field is wrong: `invalid-figure`, `invalid-pieces` or `invalid-witness`.
- One rotation step of `hex` is a sixth of a turn around the origin: the cell `[q, r]` turns to `[-r, q + r]`. Six steps make a full turn. An offset `at` adds one value at a time: `[q, r]` moves to `[q + at.q, r + at.r]`.
- `square`: the list is `[col, row]`. One rotation step is a quarter turn around the origin: the cell `[col, row]` turns to `[-row, col]`. Four steps make a full turn. An offset `at` adds one value at a time, as on `hex`.
- `triangle`: the list is `[col, row]`. The cell points up when `col + row` is even, and down when it is odd. One rotation step is a sixth of a turn around the vertex at the origin, and it flips the orientation: an up cell turns to `[(col - 3·row + 2) / 2, (col + row) / 2]`, and a down cell to `[(col - 3·row + 3) / 2, (col + row - 1) / 2]`. Six steps make a full turn, and the six triangles around the origin vertex are `[0, 0]`, `[1, 0]`, `[2, 0]`, `[2, 1]`, `[1, 1]` and `[0, 1]`, in the order of the steps.
- An offset `at` of `triangle` counts lattice cells, not triangles: one step of `col` is two triangles to the right, and one step of `row` is one row down and one triangle to the right. So `[col, row]` moves to `[col + 2·at.col + at.row, row + at.row]`, and a move keeps the orientation of each cell. For example, `at` `[1, 0]` takes the up cell `[0, 0]` to the up cell `[2, 0]`.
- Another topology gives the length of its list, its own rotation step and its own move. The API never rejects a level only because its topology is not `hex` (DS-6). The Fit check needs the rotation step and the move, so the API rejects a Fit level of a topology that it does not know with `unknown-topology`. It knows `hex`, `square` and `triangle`, with the rules of the app ([#229](https://github.com/Hexablock-Suite/hexablock-api/issues/229)).

## The Fit section

| Field     | JSON type       | Rule                                                                                                                                       |
| --------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `figure`  | list of cells   | The cells that the player must cover. One coordinate or more.                                                                              |
| `pieces`  | list of objects | Each piece is `{ "id": string, "cells": list of cells }`. The `id` is a non-blank text. The cells are relative to the origin of the piece. |
| `witness` | list of objects | The solution of the designer (A5). Each entry is `{ "piece": string, "rotation": number, "at": cell }`.                                    |
| `stars`   | list of objects | The star thresholds, from the first star up. Each one is `{ "maxMoves": number, "maxElapsedMs": number }`, two whole numbers of 0 or more. |

- A witness entry places one piece. The piece turns `rotation` steps around its origin, and then it moves by `at`: each turned cell, moved by `at` as its topology says, is a covered cell. On `hex` and `square` the move is the turned cell plus `at`; on `triangle`, `at` counts lattice cells. `rotation` is a whole number of steps of the topology, never degrees, and a negative count turns the other way. A piece only rotates; it is never mirrored (A5, C7).
- A5: the pieces cover the figure exactly. The witness places each piece once. The areas of the pieces add up to the area of the figure, and the witness covers each cell of the figure once, with no cell outside it. Equal areas are not enough. A cell that the figure lists twice counts twice, so no witness covers that figure exactly. A level that fails A5 gives `unequal-area` when the areas differ, and `inexact-witness` otherwise.
- A Fit star needs both of its limits: the moves of the play are at most `maxMoves`, and its time is at most `maxElapsedMs` milliseconds (hexablock-app#60). The stars are cumulative: star N needs star N-1, so a play gets one star for each leading threshold that it meets (DS-6).

## The Sort section

| Field    | JSON type       | Rule                                                                                                                                     |
| -------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `radius` | number          | A whole number of 1 or more. The board holds every cell at that distance or less from its center. On `hex`, the radius 2 gives 19 cells. |
| `goals`  | number          | A whole number of 1 or more: the count of stacks that the player clears to win.                                                          |
| `source` | JSON object     | The piece source (app A4): a seeded source or a fixed list of stacks, as the next list says.                                             |
| `stars`  | list of objects | The star thresholds, from the first star up. Each one is `{ "maxMoves": number }`, a whole number of 0 or more.                          |

- A seeded source is `{ "seed": number, "colors": list of strings }`. The seed is a whole number from 0 to 4294967295, and the same seed gives the same stacks. A draw picks a color from `colors` by its place in the list.
- A fixed source is `{ "stacks": list of stacks }`. A stack is a list of color names, from the bottom tile to the top tile. The source gives the stacks in their order.
- A color name is a non-blank text, such as `red`. Two names are the same color only when they are written the same way.
- A Sort star needs one limit: the moves of the play are at most `maxMoves`. The stars are cumulative, as for Fit (DS-6).
- The most stars that a result of a level can carry is the number of its star thresholds, for Fit and for Sort (DS-6, [#135](https://github.com/Hexablock-Suite/hexablock-api/issues/135)). `POST /progress` rejects a result with more stars, and a result of a level that the API does not hold.

## Shape rules for both sections

- Each object holds exactly the fields of its table. A missing field and another field are both a wrong shape.
- Each list holds one item or more: the figure, the pieces, the cells of a piece, the witness, the stars, the colors, the stacks and each stack.
- A whole number is a JSON number with no fraction, inside the safe integer range of JavaScript.
- The API answers a level that breaks a rule with a level problem, never with a server error. The problem names the broken field, for example `invalid-figure` or `invalid-source`. The next section lists every code that a client sees.

## Level problems

`PUT /v1/levels` answers a level that breaks a rule with a 400 and the error body of API-FR-06. Each detail names one level and gives the code of the first rule that it breaks, for example `gameId "hexa-fit", levelId "fit-01": invalid-figure`. The code is the whole message: the API adds no text to it (decision 11 of [`architecture/classes.md`](architecture/classes.md)). A client sees these 18 codes of the type `LevelProblem` in `src/domain/level/level-problem.ts`, in the order of the 400 answer. The `PUBLISHED_CODES` record of `src/adapters/http/levels.controller.ts` lists them in that order (#470):

| Code                  | Field or rule       | The level breaks the rule when                                                                                                                                                                                            |
| --------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `invalid-order`       | `order`             | The order is not a whole number of 1 or more.                                                                                                                                                                             |
| `invalid-version`     | `version`           | The version is not a whole number of 1 or more.                                                                                                                                                                           |
| `invalid-topology`    | `topology`          | The topology is not a lowercase slug.                                                                                                                                                                                     |
| `game-without-levels` | `gameId`            | The game has no level files, such as `hexa-lines` (API-FR-04).                                                                                                                                                            |
| `unknown-topology`    | `topology`          | A Fit level names a topology that the API does not know. The API knows `hex`, `square` and `triangle`.                                                                                                                    |
| `invalid-section`     | `section`           | The section is not an object, or it has a field that the section of its game does not have. A missing field gives the code of that field.                                                                                 |
| `invalid-figure`      | Fit `figure`        | The figure is not a list of one cell or more, or one of its cells is not a cell of the topology.                                                                                                                          |
| `invalid-pieces`      | Fit `pieces`        | The pieces are not a list of one piece or more, or a piece breaks a rule of its `id` or of its `cells`, or one of its cells is not a cell of the topology.                                                                |
| `invalid-witness`     | Fit `witness`       | The witness is not a list of one entry or more, an entry breaks a rule of its `piece`, its `rotation` or its `at`, or its `at` is not a cell of the topology.                                                             |
| `invalid-stars`       | Fit or Sort `stars` | The stars are not a list of one threshold or more, or a threshold breaks a rule of its limits.                                                                                                                            |
| `unequal-area`        | Fit, A5             | The witness places each piece once, but the cells that it covers do not have the area of the figure.                                                                                                                      |
| `inexact-witness`     | Fit, A5             | The witness does not place each piece once, or it does not cover each cell of the figure once.                                                                                                                            |
| `invalid-radius`      | Sort `radius`       | The radius is not a whole number of 1 or more.                                                                                                                                                                            |
| `invalid-goals`       | Sort `goals`        | The goal is not a whole number of 1 or more.                                                                                                                                                                              |
| `invalid-source`      | Sort `source`       | The source is neither a seeded source nor a fixed source, or it is both, or its seed, a color or a stack breaks a rule.                                                                                                   |
| `older-version`       | `version`           | The version is lower than the stored version of the level (S3-10).                                                                                                                                                        |
| `changed-content`     | `version`, content  | The version equals the stored version of the level, but the `order`, the `topology` or the `section` differs from the stored content (S3-10). An equal version is accepted only when the copy repeats the stored content. |
| `repeated-level`      | batch               | Two entries of one update batch hold the same `gameId` and `levelId`; every entry after the first gets the code, and no level of the batch is saved (#305).                                                               |

- A part of a field gives the code of its field, so the code names the field that the author fixes. For example, a witness entry with the rotation `1.5` gives `invalid-witness`, and a source with the seed `-1` gives `invalid-source`.
- A body of the wrong shape, a level with a missing or an extra field, and a `gameId` or a `levelId` that breaks its rule give a sentence, not a code.
- `GET /v1/levels` names a stored level that breaks a rule in `unavailable`, with the code of its first broken rule in `reason`. That code is one of the codes above except `older-version`, `changed-content` and `repeated-level`, which the update answers alone, or `invalid-game-id` or `invalid-level-id` when the stored `gameId` or `levelId` breaks its rule.

## Complete Fit example

The figure is two rows of three hex cells. Piece `a` covers three cells with no rotation. Piece `b` turns one step, so its cells `[0, 0]` and `[1, 0]` become `[0, 0]` and `[0, 1]`, and then it moves by `[2, 0]`. Piece `c` covers the last cell.

```json
{
  "gameId": "hexa-fit",
  "levelId": "fit-01",
  "order": 1,
  "version": 1,
  "topology": "hex",
  "section": {
    "figure": [
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1]
    ],
    "pieces": [
      {
        "id": "a",
        "cells": [
          [0, 0],
          [1, 0],
          [0, 1]
        ]
      },
      {
        "id": "b",
        "cells": [
          [0, 0],
          [1, 0]
        ]
      },
      {
        "id": "c",
        "cells": [[0, 0]]
      }
    ],
    "witness": [
      { "piece": "a", "rotation": 0, "at": [0, 0] },
      { "piece": "b", "rotation": 1, "at": [2, 0] },
      { "piece": "c", "rotation": 0, "at": [1, 1] }
    ],
    "stars": [
      { "maxMoves": 12, "maxElapsedMs": 120000 },
      { "maxMoves": 8, "maxElapsedMs": 60000 },
      { "maxMoves": 4, "maxElapsedMs": 30000 }
    ]
  }
}
```

The witness covers the figure exactly, so the level passes A5:

| Piece | Rotation | At       | Covered cells                |
| ----- | -------- | -------- | ---------------------------- |
| `a`   | 0        | `[0, 0]` | `[0, 0]`, `[1, 0]`, `[0, 1]` |
| `b`   | 1        | `[2, 0]` | `[2, 0]`, `[2, 1]`           |
| `c`   | 0        | `[1, 1]` | `[1, 1]`                     |

The pieces have 3 + 2 + 1 = 6 cells, the same area as the figure. The fewest moves are 4: three placements and one rotation (hexablock-app#60), so the third star can be won.

## Complete Sort example

The board is the hex board of radius 2, with 19 cells. The player clears 3 stacks to win. The source draws stacks from seed 20261115 with three colors.

```json
{
  "gameId": "hexa-sort",
  "levelId": "sort-01",
  "order": 1,
  "version": 1,
  "topology": "hex",
  "section": {
    "radius": 2,
    "goals": 3,
    "source": { "seed": 20261115, "colors": ["red", "green", "blue"] },
    "stars": [{ "maxMoves": 40 }, { "maxMoves": 30 }, { "maxMoves": 20 }]
  }
}
```

A level with a fixed source writes the stacks in place of the seed and the colors. Only the `source` field changes:

```json
{
  "stacks": [["red", "red", "blue"], ["green"], ["blue", "green"]]
}
```
