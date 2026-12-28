# Football

A prototype, not a game yet, and not listed on the start page: football in the first person, on one phone, played by moving. It is there to find out whether the screen can be read while jogging, and whether steps, pushes, and leaning can be told apart.

- Jog in place to run, turn to look around, lean the phone to step aside, and push it to hit the ball. Or play with buttons; on a PC with W, A, D, the mouse, and the space bar
- "Goal ahead" makes the way the phone looks now the way to the goal, as the sense of direction of a phone drifts
- The settings, ⚙, show what the sensors say, and how sensitive the steps and the pushes are; "Copy the last 30 seconds" copies the signals, to tune the limits by. They stay on the phone until they are pasted somewhere

In the code:

- `npm install` in the folder above, then `npm run build`: makes `index.html`, everything inside
- `npm test`: the sensors with made-up signals, the ball, then the whole page in Chrome with a simulated phone
- `src/`: `sensors.js` the steps, the pushes, and the look; `play.js` the ball, the goal, and the goalkeeper; `stadium.js` and `characters.js` the 3D, by [three.js](https://github.com/mrdoob/three.js); `main.js` the page; `sound.js` the sounds, all made in code
