# SpinRoom

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![UI](https://img.shields.io/badge/UI-Turkish-4B5563)

Single-room 3D table tennis with reactive AI opponents and a local character editor.

![SpinRoom Gameplay](docs/gameplay.gif)

## Why SpinRoom?

Most small 3D table tennis builds stop at bouncing a ball between two paddles. SpinRoom focuses on the moments between points:

- **Physical ball pickup:** When a ball hits the floor, the opponent bends down to grab it instead of resetting instantly.
- **Voiced reactions:** Randomized post-point voice lines with live subtitles during the match.
- **3 AI profiles:** Easy, Medium, and Hard opponents with distinct voices and selectable target scores.
- **Built-in character editor:** 6 tabs (hair, face, eyes, outfit, accessories like wristbands and glasses style, and racket), saved locally.

## Character Editor

![SpinRoom Character Editor](docs/editor.jpg)

## Controls

| Screen | Input | Action |
| :--- | :--- | :--- |
| Match | `Mouse` / `A`-`D` | Move racket |
| Match | `Click` / `Space` | Serve & hit |
| Match | `Esc` | Pause |
| Editor | `A`-`D` / `Left Drag` | Rotate character |
| Editor | `Enter` / `Esc` | Save & return / Back |

## Run Locally

```bash
git clone [https://github.com/AsutayPoyraz/SpinRoom.git](https://github.com/AsutayPoyraz/SpinRoom.git)
cd SpinRoom
npm install
npm run dev
```
