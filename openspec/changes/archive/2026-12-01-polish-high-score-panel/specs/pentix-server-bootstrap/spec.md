## MODIFIED Requirements

### Requirement: Startup reads its storage settings and reports the resolved paths

`apps/pentix-server/src/main.ts` SHALL load its storage settings through `loadPentixServerSettings()` before it builds any store. It SHALL build the SQLite store from the resolved `dataFile`, and it SHALL NOT build a store from a built-in path. It SHALL build the server logger and the client sink from the resolved `logDirectory`.

After the server listens, it SHALL write one `info` record with the listening URL, the API reference path, and the OpenAPI document path. It SHALL write one `info` record with the settings file, the data file, the backup directory, and the log directory. The server logger SHALL write those records to standard output and to `server.log`.

After the records land, the process SHALL write one plain-text banner to standard output. The banner SHALL hold one line of `=` characters above the URLs and one such line below them. It SHALL hold one line with the API reference URL and one line with the OpenAPI document URL. The banner SHALL carry no JSON and SHALL NOT reach `server.log`. `startupBannerLines(options)` in `apps/pentix-server/src/startup-banner.ts` SHALL build the lines from the listening URL and the two paths, and `main.ts` SHALL write them through one `process.stdout.write` call.

A settings failure SHALL print the error message to standard error and SHALL exit with code `1`. The process does not know the log directory before it reads the settings.

`PENTIX_SERVER_HOST` and `PENTIX_SERVER_PORT` SHALL keep their current meaning. The app settings file SHALL NOT hold a host, a port, or any other server setting.

#### Scenario: Startup names the resolved paths

- **GIVEN** the shipped settings file and no environment override
- **WHEN** the server starts
- **THEN** the output names `apps/pentix-server/settings.json`
- **AND** it names `C:\db\pentix\pentix.db` as the data file
- **AND** it names `C:\db\Backups\pentix` as the backup directory
- **AND** it names the repository `logs` folder as the log directory
- **AND** the server answers on its usual host and port

#### Scenario: The startup report also reaches the server log file

- **GIVEN** a server started with a temporary log directory
- **WHEN** the server listens
- **THEN** a stamped `-server.log` file in that directory holds one `info` record per startup fact
- **AND** each record carries the field of its fact
- **AND** no banner line appears in that file

#### Scenario: The banner names the two URLs

- **GIVEN** a server that listens on `http://127.0.0.1:3100`
- **WHEN** a reader reads standard output after the listen
- **THEN** one banner line holds `http://127.0.0.1:3100/docs`
- **AND** one banner line holds `http://127.0.0.1:3100/openapi.json`
- **AND** one line of `=` characters sits above both lines
- **AND** one line of `=` characters sits below both lines

#### Scenario: A broken settings file stops the start

- **GIVEN** a settings file that holds no `dataFile` key
- **WHEN** the server starts
- **THEN** the output names the missing key and the settings file
- **AND** the process exits with code `1`
- **AND** the server opens no store
- **AND** the process opens no log file

#### Scenario: Host and port stay outside the settings file

- **GIVEN** a process that sets `PENTIX_SERVER_PORT` to `3999`
- **WHEN** the server starts from the shipped settings file
- **THEN** the server listens on port `3999`
- **AND** the settings file still holds only `dataFile`, `backupDirectory`, and `logDirectory`
