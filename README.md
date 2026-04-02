# PIB Connect

PIB Connect is a desktop application for controlling and visualizing a physical robot in real time.
It acts as a digital twin and combines a modern 3D interface with low-latency hardware control.

## Highlights

- Real-time 3D robot visualization
- Dual control path: direct serial (Tauri/Rust) and REST API integration
- Joint control with calibration support
- Program editing and AI-assisted interaction panels
- Cross-platform desktop builds via Tauri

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
