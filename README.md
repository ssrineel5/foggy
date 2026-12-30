# Foggy

A 60-second test that shows how tired your brain is. **Try it: https://ssrineel5.github.io/foggy/**

You tap when a lighthouse lights up. If you allow it, AI on your device also looks for long blinks. Foggy compares you with your own normal and tells you what to do next.

Made for the 12 Days of AI hackathon, AI for People track.

## How it works

| File | What it does |
|---|---|
| `index.html` | The page |
| `style.css` | Colors, type and motion |
| `app.js` | The test, the camera and the result |
| `logic.js` | The scoring rules |
| `scene.js` | The 3D lighthouse, sea and fog, built in code with Three.js |

- **Reactions:** your result is the middle value of all your taps. Over 500 ms, or a missed light, counts as slow.
- **Normal:** the middle of your last five rested tests, once you have three.
- **Eyes:** MediaPipe Face Landmarker scores how closed your eyes are, about 12 times a second. It pauses while the lamp is on so it can't slow your taps down.
- **Fair timing:** both pictures of the lamp are painted before the test, so no 3D is drawn while you're being timed.
- **Private:** there are no accounts and no server. Video is never saved or sent, and results stay in your browser.

## Limits

Foggy gives an estimate. The cut-offs in `logic.js` were chosen for this project and have not been medically tested. A good result never means you are safe to drive.

## Run it

`python3 -m http.server`, then open `http://localhost:8000`.
