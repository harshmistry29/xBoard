# xBoard — Collaborative Sketch & Diagram Studio

An Excalidraw-inspired whiteboard application built with **React**, **TypeScript**, **Rough.js**, **Socket.IO**, **WebRTC**, and **MongoDB**. Works seamlessly **offline** (auto-saved in the browser) and in **live multiplayer rooms** with shareable **Room Keys** and built-in **WebRTC voice calling**.

## Key Features
- **Smooth Infinite Canvas Navigation**: Scroll anywhere to pan smoothly, hold `Ctrl+Scroll` (or pinch on trackpad) to zoom at the cursor, `Space+Drag` or Hand tool to pan, `Shift+1` to fit all shapes, and a one-click **Back to Content** button when scrolled away.
- **Excalidraw-Style Drawing & Smart Sizing**: Sketchy or crisp Rectangles (sharp/rounded), Diamonds, Circles/Ellipses, Triangles, Sticky Notes, Images (drag & drop or upload), Freehand Ink, and Straight/Curved/Elbow Connectors with anchor snapping and automatic arrow repositioning.
- **Proportional Text & Inline Editing**: Open-canvas text scales automatically to your zoom level, shape labels size proportionally to their shape and wrap cleanly inside, and resize/endpoint handles update cursor icons (`nwse-resize`, `move`, `grab`) with live dimension/angle badges.
- **Shape Library & Layers**: 3 curated SVG-previewed shape libraries (**Flowchart**, **Architecture**, **UI & Notes**) with click-or-drag insertion, **Save Selected** personal library items, and a **Layers Sidebar** (rename, reorder, hide/show, lock/unlock).
- **Live Collaboration, Permissions, Comments & Voice**: Real-time drawing sync, colored cursors, Editor/Viewer roles, Follow User viewport, threaded object comments, live room chat, email invites, and WebRTC voice calls with speaking indicators.
- **Simple Canvases Dashboard & Exports**: Manage all saved canvases, Favorites, and Trash with auto-thumbnails, optional JWT user accounts, Light/Dark themes, and export to **PNG**, **Copy PNG**, **SVG**, **PDF**, and `.xboard.json`.

## Setup & Run

1. **Install dependencies** (inside `xBoard/`):
   ```bash
   npm run install-all
   ```
2. **Start both Server (`5050`) and Client (`5176`)**:
   ```bash
   npm run dev
   ```
   Or run `npm run dev-client` alone for offline-only mode.
