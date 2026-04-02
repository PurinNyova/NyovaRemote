# NyovaRemote Plan

## Objective
Build a local, web-based remote management application for office LAN usage that provides a browser UI for trusted administrators to launch remote operations against Windows hosts, primarily through PowerShell remoting and native Windows tooling.

## Core Goals
1. Provide quick host access over LAN from a browser-based dashboard.
2. Support one-click RDP launch using native Windows Remote Desktop.
3. Support reusable PowerShell command presets using `Invoke-Command`.
4. Support Windows hostname targeting such as `PC-01` in addition to IP addresses.
5. Include credential profiles so administrators can select how remoting authenticates.
6. Keep the first version local-first, simple to deploy, and optimized for a trusted office environment.
7. Expose backend endpoints that can be tested automatically.

## Recommended Stack
- **Backend:** Node.js + Express
- **Frontend:** Static HTML/CSS/JavaScript served by Express
- **Execution layer:** PowerShell invoked from the Node backend
- **Storage:** JSON file persistence for hosts, presets, credentials, and history
- **Testing:** Node test runner + Supertest for endpoint tests
- **Process model:** Single local server running on an admin workstation

## Proposed Features

### Requested Features
1. **Quick RDP Launch**
   - Store office hosts with display name, hostname/IP, and optional notes.
   - Launch Windows RDP (`mstsc`) to a selected host from the backend.
   - Return clear success/error status to the UI.

2. **Command Presets via PowerShell `Invoke-Command`**
   - Define reusable command presets with name, description, target script snippet, and execution mode.
   - Run presets against one or more selected hosts.
   - Capture stdout/stderr and return execution results per host.

### Additional Essential Features
3. **Host Inventory Management**
   - Add, edit, delete, and list managed hosts.
   - Accept hostnames like `PC-01`, FQDNs, or IP addresses.
   - Auto-detect LAN hosts already visible to the admin workstation and allow selective import into inventory.
   - Persist host metadata locally.
   - Show host health fields such as last execution time and last known status.

4. **Credential Profiles**
   - Store reusable credential profiles with display name, username, auth mode, and optional domain.
   - Link a default credential profile to each host.
   - Keep secrets separate from host inventory for cleaner administration.
   - For v1, store passwords locally in plain JSON only for trusted LAN use, with clear upgrade path to DPAPI or Windows Credential Manager.

5. **Execution History / Audit Log**
   - Persist a recent history of remote actions.
   - Record what action was run, against which host, when, and whether it succeeded.
   - Useful for office accountability and troubleshooting.

6. **Connection Test / Ping Check**
   - Provide a lightweight endpoint to test whether a host is reachable.
   - Helps admins avoid launching commands against offline systems.

7. **Power Actions**
   - One-click restart and shutdown operations for managed hosts.
   - Use PowerShell remoting or built-in Windows shutdown tooling.
   - Require explicit host selection and log every action.

8. **Remote Terminal**
   - Provide a controlled remote terminal panel for ad-hoc commands.
   - Support selecting a host and credential profile, then run a command via `Invoke-Command`.
   - Return stdout/stderr with action history.
   - Intended for trusted admin usage only.

9. **Safety Guardrails**
   - Validate hostnames, IPs, usernames, and preset payloads.
   - Default to preset-based execution for routine operations.
   - Keep remote terminal clearly separated as an advanced/admin-only action.
   - Restrict app binding to local/LAN-oriented deployment configuration.

## High-Level Architecture

### Frontend
A single-page dashboard with sections for:
- Host inventory
- Credential profiles
- Command presets
- Quick actions
- Remote terminal
- Execution history
- Result viewer

### Backend API
Planned endpoints:
- `GET /api/health`
- `GET /api/hosts`
- `POST /api/hosts`
- `GET /api/hosts/discover`
- `POST /api/hosts/import`
- `PUT /api/hosts/:id`
- `DELETE /api/hosts/:id`
- `POST /api/hosts/:id/ping`
- `GET /api/credentials`
- `POST /api/credentials`
- `PUT /api/credentials/:id`
- `DELETE /api/credentials/:id`
- `GET /api/presets`
- `POST /api/presets`
- `PUT /api/presets/:id`
- `DELETE /api/presets/:id`
- `POST /api/rdp/launch`
- `POST /api/actions/restart`
- `POST /api/actions/shutdown`
- `POST /api/commands/execute`
- `POST /api/terminal/execute`
- `GET /api/history`

### Data Model

#### Host
- `id`
- `name`
- `address`
- `notes`
- `discoverySource` (nullable)
- `credentialId` (nullable)
- `lastStatus`
- `lastSeenAt`
- `createdAt`
- `updatedAt`

#### Credential Profile
- `id`
- `name`
- `username`
- `password`
- `domain`
- `authMode`
- `createdAt`
- `updatedAt`

#### Preset
- `id`
- `name`
- `description`
- `scriptBlock`
- `createdAt`
- `updatedAt`

#### History Entry
- `id`
- `type` (`rdp`, `command`, `ping`, `restart`, `shutdown`, `terminal`)
- `targetHostIds`
- `presetId` (nullable)
- `credentialId` (nullable)
- `status`
- `summary`
- `details`
- `createdAt`

## Implementation Phases

### Phase 1: Project Bootstrap
- Initialize Git repository.
- Create Node.js project.
- Add Express backend and static frontend scaffold.
- Add base folders for data, scripts, tests, and public assets.

### Phase 2: Data and API Foundations
- Implement JSON-backed storage helpers.
- Implement CRUD endpoints for hosts.
- Implement LAN host auto-detection and selective import endpoints.
- Implement CRUD endpoints for credential profiles.
- Implement CRUD endpoints for presets.
- Implement history logging service.
- Implement health endpoint.

### Phase 3: Remote Operations
- Implement hostname-friendly host targeting.
- Implement ping endpoint using PowerShell.
- Implement RDP launch endpoint using `mstsc`.
- Implement restart and shutdown endpoints.
- Implement preset execution endpoint using `Invoke-Command`.
- Implement remote terminal endpoint using `Invoke-Command`.
- Add result normalization and error handling.

### Phase 4: Web UI
- Build dashboard layout.
- Add host management forms.
- Add host auto-detection panel with scan and import actions.
- Add credential management forms.
- Add preset management forms.
- Add quick launch, power actions, and terminal actions.
- Add history viewer and result panel.

### Phase 5: Quality and Validation
- Add backend endpoint tests.
- Validate major success and failure flows.
- Improve UX messages and basic styling.

## Security and Operational Notes
- This tool is intended for trusted LAN environments and admin usage.
- PowerShell remoting must already be configured in the office environment.
- Native RDP launch works on Windows only.
- Host targeting supports PC names like `PC-01`, DNS names, and IP addresses.
- Host auto-detection relies on what the local Windows workstation can observe on the LAN, primarily via the local neighbor cache and reverse DNS where available.
- For v1, credentials can be stored locally for convenience, but should be upgraded later to DPAPI or Windows Credential Manager.
- Remote terminal is powerful and should be treated as an advanced admin-only tool.
- If future hardening is needed, add authentication, RBAC, encrypted storage, secret vault integration, and HTTPS.

## Git / Delivery Workflow
1. Create [`plan.md`](plan.md).
2. Initialize Git repository.
3. Implement each phase incrementally.
4. Commit after each completed implementation point or grouped milestone.
5. Run backend endpoint tests before finalization.
6. Push to remote repository once configured.

## Definition of Done
- [`plan.md`](plan.md) exists and reflects the agreed scope.
- App can run locally and serve a web dashboard.
- Hosts, credentials, and presets can be managed through the API and UI.
- LAN host auto-detection can scan visible hosts and selectively import them into inventory.
- RDP launch, ping, restart, shutdown, preset execution, and terminal endpoints function with validation.
- Hostnames like `PC-01` are supported as normal targets.
- History is recorded for remote actions.
- Backend endpoint tests pass.
- Git history contains milestone commits.
- Repository is ready to push or pushed if a remote is configured.
