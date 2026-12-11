# Paseo Kanban

A Kanban board plugin for [Paseo](https://paseo.sh). Organize tasks in columns and link each task to the Paseo workspaces and agent sessions where the work happens.

> The interface is in Brazilian Portuguese.

## Features

- **Board**: columns `A fazer`, `Em andamento` and `Concluído` by default. You can create, rename, reorder, color and delete columns. When you delete a column, its tasks move to another column.
- **Tasks**: each task has a title, description, priority and color. Drag cards between columns, or reorder them inside a column.
- **Paseo sessions**: link one or more workspaces to a task, including workspaces on other connected computers, plus one agent. Open a linked session from the card, or send the task as a prompt to the agent.
- **Jira**: attach ticket keys such as `PROJ-123` to a task. Click a key to open the ticket in the browser.
- **Navigation**:
  - A sidebar item and a Command Center entry ("Abrir Kanban") open the board.
  - Workspaces linked to a task get a small Kanban badge in the sidebar.
  - Each workspace header gets a "Kanban" button that goes back to the board.
- **Cleanup**: when you archive a workspace or agent, the plugin removes its links from tasks.
- **Backgrounds**: subtle animated board backgrounds (none, rain, snow, stars, Matrix). They stop moving when the system "reduce motion" setting is on.

## Requirements

- Paseo 0.18.2 or later.
- Plugins enabled on the daemon (Settings > Plugins).

## Install

```bash
paseo plugin install github:rcase31/paseo-kanban
```

The Kanban board then appears in the sidebar.

## Configuration

To open Jira tickets, go to **Settings > Plugins > Kanban** and set your Jira site address, for example `https://yourcompany.atlassian.net`. Without it, ticket keys still show on cards but do not open.

## Data

The board is stored on the daemon machine in `$PASEO_HOME/plugin-data/paseo-kanban/board.json`, which by default is `~/.paseo/plugin-data/paseo-kanban/board.json`. It is synced to open Paseo clients over a plugin RPC and subscription. The plugin does not call the Jira API or any other external service.

## Limitations

- The workspace badge and the header button show only for workspaces on the host that runs the plugin. Paseo does not offer these for remote hosts.
- Automatic unlinking on archive works only for the local daemon.

## Development

```bash
npm install
npm run typecheck
paseo plugin install /absolute/path/to/paseo-kanban
paseo plugin reload paseo-kanban   # after each change
```

Project layout:

| Path | Runtime | Contents |
| --- | --- | --- |
| `index.client.tsx`, `client/` | Paseo app (React Native) | The board UI |
| `index.server.ts`, `server/` | Daemon subprocess | Board storage |
| `shared/` | Both | Zod contracts and settings |
