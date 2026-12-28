# Football

A prototype, not a game yet, and not listed on the start page: football in the first person, on one phone, played by moving. It is there to find out whether the screen can be read while jogging, and whether steps, pushes, and leaning can be told apart.

- Jog in place to run, turn to look around, lean the phone to step aside, and push it to hit the ball, which goes where the marker is, as high as you look
- Look at Frosty, the teammate, and push: that is a pass; he gives it back, or shoots
- A shot comes down somewhere within the circle of the marker, a harder one further from its middle
- Swipe left or right before the push, and the ball sets off to that side, then curls back to where you look: a swipe to the right curls it to the left; dots on the grass show its way. A tap makes it straight again, and so does a hit
- Or play with buttons: hold "Hit" for a stronger one, and slide it aside to curl. On a PC: W, A, D, the mouse, the space bar, Q and E to curl, and R for the ball
- Hold ▼ and jog to run backwards, still looking ahead; tap it to turn right round, without turning yourself. S on a PC
- Hold a finger on the screen for a moment, then slide it, to look around while running the same way; let go, and the view comes back. A hit still goes ahead
- 🎥 switches between the view from the eyes of the player and one from behind and above them; the page remembers it. V on a PC. The game is played the same way in both
- With the ball the player runs 15% slower, so that a defender can catch up; it can be changed in the settings
- "Ball to me" brings the ball back to the feet of the player, wherever it is
- "Goal ahead" makes the way the phone looks now the way to the goal, as the sense of direction of a phone drifts
- The crowd murmurs, louder as the ball nears the goal, groans when a shot is saved, hits a post, or just misses, and roars at a goal; the ball is heard from the side where it is. The sound is turned off in the settings
- After a shot its speed is shown, and the best one is kept. How hard a push must be, how fast the weakest and the strongest shots are, and how far they scatter, can be changed in the settings, ⚙, for as long as the usual values are being found
- The settings also show what the sensors say; "Copy the last 30 seconds" copies the signals, to tune the limits by. They stay on the phone until they are pasted somewhere

In the code:

- `npm install` in the folder above, then `npm run build`: makes `index.html`, everything inside
- `npm test`: the sensors with made-up signals, the ball, then the whole page in Chrome with a simulated phone
- `src/`: `sensors.js` the steps, the pushes, and the look; `play.js` the ball, the goal, the goalkeeper, and the teammate; `stadium.js` and `characters.js` the 3D, by [three.js](https://github.com/mrdoob/three.js); `main.js` the page; `sound.js` the sounds
- `sounds/`: the [recordings](sounds/README.md), with their sources
