# PIB Connect

PIB Connect is a desktop application for controlling and visualizing a physical robot in real time.
It acts as a digital twin and combines a modern 3D interface with low-latency hardware control.

## Highlights

- Real-time 3D robot visualization
- Dual control path: direct serial (Tauri/Rust) and REST API integration
- Joint control with calibration support
- Program editing and AI-assisted interaction panels
- Cross-platform desktop builds via Tauri

## Feature Set

### Workspace and Project Lifecycle

- Project browser for creating, opening, loading, and deleting projects
- Two project types:
	- `code`: full workflow with 3D, controls, poses, Blockly, Python, and AI
	- `live`: focused live-control workflow
- Local project persistence plus file-based save/load (`.pib` JSON)
- Split-view mode between 3D and editor tabs with draggable divider
- Top-level tabs: Live, Controls, Poses, Blocks, Python, AI

### Digital Twin and Live Robot Control

- URDF-based 3D model rendering with real-time joint updates
- View presets for full robot, head, right arm, left arm, right hand, left hand
- 30 controllable joints across neck, arms, and both hands
- Grouped slider controls with hand grip shortcuts
- One-click reset to startup pose
- Direct 3D manipulation with interactive handles
- Pairing mode for aligning 3D pose with real robot before applying

### Controls, Poses, and Workflows

- Controls tab with dedicated sections:
	- Motors: joint and grouping controls
	- Poses: save current pose and manage reusable poses
	- Camera: live feed and camera settings
- Pose management features:
	- Save, apply, rename, delete poses
	- Local persistence with backend-aware sync behavior
- Pose Workflow editor:
	- Build multi-step pose sequences
	- Per-step delay
	- Reorder steps
	- Play/stop
	- Optional loop mode

### Programming (No-Code + Python)

- Blockly editor with dark theme and autosave
- PIB-specific Blockly blocks:
	- move to pose
	- set motor
	- wait
	- repeat
	- print
- Automatic Python generation from Blockly workspace
- Monaco-based Python editor for direct code editing
- Embedded run console with live output and clear controls

### Execution Targets and Runtime

- Explicit execution target switch:
	- Simulator (default)
	- Real robot
- Run and stop controls in both UI and desktop menu
- Safety rule: robot execution is blocked when backend is not connected
- Local simulator for Blockly and constrained PIB-style Python
- Stop behavior restores simulator start pose
- Backend execution flow for real robot programs via pib-backend program API

### AI Assistant and Chat

- Dedicated AI tab with:
	- Chat sidebar and multiple chat sessions
	- Chat panel with streaming-style response UX
	- Input panel with optional speech/voice interaction controls
	- Vision preview component
- Personality support:
	- Select personality
	- Edit name, prompt/description, gender, language, and assigned model
- Model endpoint options:
	- pib-backend
	- TRYB
	- Custom endpoint
- Model selection support including vision-capable model indicators

### Camera and Media Controls

- Embedded camera feed in Controls tab
- Streaming via MJPEG and ROSBridge modes
- Automatic fallback from MJPEG to ROSBridge when needed
- Retry handling and stream status/error indicators
- Camera settings controls for quality, refresh rate, and resolution-related parameters

### Connectivity, Settings, and Safety

- Connection settings for robot IP, REST API port, and ROSBridge port
- Backend connection test and status indicator
- Periodic health checks
- Mock mode for hardware-free workflows
- Runtime ROSBridge initialization/disconnect based on backend availability
- Dedicated Settings window tabs:
	- Connection
	- AI
	- Motor Controls
	- About

### Calibration and Motor Alignment

- Calibration mode toggle for guided alignment workflows
- Pairing controls in settings and live controls
- Per-joint visual alignment helpers:
	- invert direction
	- 180-degree half-turn override
- Import/export-ready calibration data paths in app workflow

### Desktop Integration (Tauri)

- Native desktop menus for file, view, program, settings/help actions
- Keyboard shortcuts for common actions (new/open/save/run/stop/settings/tabs)
- Native open/save dialogs
- Separate Tauri windows for project and settings flows

### API and Transport Capabilities

- Mainline control path:
	- pib-backend REST APIs
	- ROSBridge for live trajectory/motion messaging
- Additional client API surfaces available in codebase:
	- motors
	- poses
	- programs
	- camera settings
	- chat/personality/model endpoints
	- bricklet-related endpoints
- Direct serial transport remains available in Tauri/Rust as a technical capability

## Tech Stack

- Frontend: React, TypeScript, Vite, React Three Fiber, Zustand, Tailwind CSS
- Backend: Rust, Tauri 2, tokio, serialport
- Package manager: pnpm

## Getting Started

```bash
pnpm install
```

## Development

```bash
# Frontend only
pnpm dev

# Full desktop app (frontend + Tauri backend)
pnpm tauri dev

# Type checking
tsc --noEmit
```

## Build

```bash
pnpm build
pnpm tauri build
```

## Project Structure

- `src/` - React frontend, state stores, UI, and 3D viewer
- `src-tauri/` - Rust/Tauri backend, commands, and serial communication
- `docs/` - Product and feature documentation

## Suggested Branching

- `main` - stable primary branch
- `dev` - active development integration branch
- `beta` - pre-release testing branch
- `release` - production release staging branch

## Documentation

- `docs/features.md` - full feature inventory and implementation status
- `docs/prd.md` - product requirements and scope
- `docs/pib-backend-functionality.md` - backend capability overview
