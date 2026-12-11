# Kanban

Kanban adds a simple task board screen to Paseo, accessible from the sidebar and Command Center.

## What it does

Organizes tasks across customizable columns (`A fazer`, `Em andamento`, `Concluído` by default) and lets you link or move tasks across different Paseo workspaces and agent sessions.

## How it works

Board state is stored locally on the daemon machine in `plugin-data/paseo-kanban/board.json` and synchronized to open Paseo clients over a plugin RPC and subscription. From each card, you can move tasks between columns in one tap, reassign a task to another Paseo session, open the linked session directly, or send the task prompt to an agent session.

## Setup

No external accounts, tokens, or extra tools are required. To open linked Jira tickets, set your Jira site address (for example `https://yourcompany.atlassian.net`) in Settings > Plugins > Kanban; without it, ticket keys are shown but do not open. Compatible with Paseo 0.18.2 and later on desktop, web, and mobile clients.

## Capabilities and data

Reads and writes only its own `board.json` file on the daemon host and reads live workspace and agent snapshots from the connected Paseo host to display and navigate to linked sessions. Jira ticket links open in the browser using the configured site address; the plugin does not call the Jira API.
