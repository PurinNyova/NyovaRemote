# NyovaRemote Plan

## Objective
Build a local, web-based remote management application for office LAN usage that provides a browser UI for trusted administrators to launch remote operations against Windows hosts, primarily through PowerShell remoting and native Windows tooling.

## Core Goals
1. Provide quick host access over LAN from a browser-based dashboard.
2. Support one-click RDP launch using native Windows Remote Desktop.
3. Support reusable PowerShell command presets using `Invoke-Command`.
4. Keep the first version local-first, simple to deploy, and optimized for a trusted office environment.
5. Expose backend endpoints that can be tested automatically.

## Recommended Stack
- **Backend:** Node.js + Express
- **Frontend:** Static HTML/CSS/JavaScript served by Express
- **Execution layer:** PowerShell invoked from the Node backend
- **Storage:** JSON file persistence for hosts and command presets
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
   - Persist host metadata locally.
   - Show host health fields such as last execution time and last known status.

4. **Execution History / Audit Log**
   - Persist a recent history of remote actions.
   - Record what preset was run, against which host, when, and whether it succeeded.
   - Useful for office accountability and troubleshooting.

5. **Connection Test / Ping Check**
   - Provide a lightweight endpoint to test whether a host is reachable.
   - Helps admins avoid launching commands against offline systems.

6. **Safety Guardrails**
   - Only allow command execution through saved presets, not arbitrary shell input in v1.
   - Basic validation on hostnames, IPs, and preset payloads.
   - Restrict app binding to local/LAN-oriented deployment configuration.

## High-Level Architecture

### Frontend
A single-page dashboard with sections for:
- Host inventory
- Command presets
- Quick actions
- Execution history
- Result viewer

### Backend API
Planned endpoints:
- `GET /api/health`
- `GET /api/hosts`
- `POST /api/hosts`
- `PUT /api/hosts/:id`
- `DELETE /api/hosts/:id`
- `POST /api/hosts/:id/ping`
- `GET /api/presets`
- `POST /api/presets`
- `PUT /api/presets/:id`
- `DELETE /api/presets/:id`
- `POST /api/rdp/launch`
- `POST /api/commands/execute`
- `GET /api/history`

### Data Model

#### Host
- `id`
- `name`
- `address`
- `notes`
- `lastStatus`
- `lastSeenAt`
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
- `type` (`rdp`, `command`, `ping`)
- `targetHostIds`
- `presetId` (nullable)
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
- Implement CRUD endpoints for presets.
- Implement history logging service.
- Implement health endpoint.

### Phase 3: Remote Operations
- Implement ping endpoint using PowerShell.
- Implement RDP launch endpoint using `mstsc`.
- Implement preset execution endpoint using `Invoke-Command`.
- Add result normalization and error handling.

### Phase 4: Web UI
- Build dashboard layout.
- Add host management forms.
- Add preset management forms.
- Add quick launch and execute actions.
- Add history viewer and result panel.

### Phase 5: Quality and Validation
- Add backend endpoint tests.
- Validate major success and failure flows.
- Improve UX messages and basic styling.

## Security and Operational Notes
- This tool is intended for trusted LAN environments and admin usage.
- PowerShell remoting must already be configured in the office environment.
- Native RDP launch works on Windows only.
- For v1, avoid arbitrary command entry to reduce misuse risk.
- If future hardening is needed, add authentication, RBAC, encrypted storage, and HTTPS.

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
- Hosts and presets can be managed through the API and UI.
- RDP launch, ping, and preset execution endpoints function with validation.
- History is recorded for remote actions.
- Backend endpoint tests pass.
- Git history contains milestone commits.
- Repository is ready to push or pushed if a remote is configured.
