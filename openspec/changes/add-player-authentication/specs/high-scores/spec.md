## ADDED Requirements

### Requirement: A guest session enters no high-score table

A session SHALL enter a high-score table only through an authenticated import or
an authenticated demo run. A guest browser session SHALL create no user, no
session log, and no high-score row. A repeated guest game SHALL leave the human
table unchanged, and the table SHALL keep its row count.

The `POST /v1/session-imports` operation SHALL answer `401` for a request without
a valid token, and it SHALL write no row on that answer.

#### Scenario: A guest game leaves the table empty

- **GIVEN** a server with an empty human table
- **WHEN** a guest finishes ten games
- **THEN** the human table holds no row
- **AND** `GET /v1/high-scores?type=human` answers with an empty `scores` array
- **AND** the server holds no session log for those games

#### Scenario: A rejected import writes no row

- **GIVEN** an empty human table
- **WHEN** a client posts a finished game without a token
- **THEN** the response status is `401`
- **AND** the table holds no row

### Requirement: A high-score row carries the authenticated user

The row of an authenticated import SHALL carry the id and the name of the token
user, and the type `human`. The stored name SHALL equal the retained user name,
because the body carries no name. The AI table SHALL keep its demo-run rows, and a
browser import SHALL NOT add an AI row.

#### Scenario: The row names the token user

- **GIVEN** a token of the user `Ada`
- **WHEN** a client imports a finished game with score `1200`
- **THEN** the human row carries the id of `Ada` and the name `Ada`
- **AND** its type is `human`
- **AND** its score is `1200`

#### Scenario: A browser import adds no AI row

- **GIVEN** an empty AI table
- **WHEN** a signed-in player imports a finished game
- **THEN** the AI table holds no row
- **AND** `GET /v1/high-scores?type=ai` answers with an empty `scores` array
