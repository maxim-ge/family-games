# Football

A prototype, not a game yet, and not listed on the start page: football in the first person, on one phone, played by moving. It is there to find out whether the screen can be read while jogging, and whether steps, pushes, and leaning can be told apart.

- Jog in place to run, turn to look around, and push the phone to hit the ball, which goes where the marker is, as high as you look
- Look at Frosty, the teammate, and push: that is a pass; he gives it back, or shoots
- A shot comes down somewhere within the circle of the marker, a harder one further from its middle
- Swipe left or right before the push, and the ball sets off to that side, then curls back to where you look: a swipe to the right curls it to the left; dots on the grass show its way. A tap makes it straight again, and so does a hit
- Or play with buttons: hold "Hit" for a stronger one, and slide it aside to curl. On a PC: W, A, D, the mouse, the space bar, Q and E to curl, and R for the ball
- Leaning the phone adds left or right to the way of running, and a finger held on the screen turns ahead into back: hold and lean to the left, and you run back and to the left, still looking ahead. With no jogging neither does anything. A double tap turns right round
- With the buttons: hold ▼, or S on a PC, to run backwards; tap it to turn right round
- The map at the top right shows everybody, with the opponents' goal at the top: you are the yellow arrow, and the wedge is what you see
- The field is of the official size: futsal, 40 × 20 m with goals of 3 × 2 m, or, by a knob of the developer mode, real football, 105 × 68 m with goals of 7.32 × 2.44 m; so are the penalty areas, the penalty spots, and the circle in the middle. Another field is a new match
- There is a goal at each end: Rudolf guards the opponents', red on the map, and Snowy yours, the blue one. The score is yours first, then theirs, and after a goal those who let it in begin from the middle
- Blitzen, the Reindeer opponent, goes for the ball, runs to your goal with it and shoots, and tackles the player who has it. A push close to them, in front of them or beside them, takes it back; from behind, within 60 degrees, it is a foul, for both sides. Where the one with the ball faced half a second before counts, so nobody wins a foul by turning their back
- A foul gives a free kick, with the opponent 5 m away in futsal and 9.15 m in football, and in the penalty area of the goal a penalty, with 10 seconds to take either; Blitzen takes theirs by themselves, and in a penalty Snowy guesses the side
- The speed is the steps a second times the length of a step, 3 m, with no top: 2.5 steps a second are 27 km/h. The length is a knob of the developer mode, which also shows the speed
- With the ball the player runs 20% slower, so that a defender can catch up
- ⚙ has the view, from the eyes of the player or from behind and above them, V on a PC; the sound; "Turn the field to face me", which makes the way the phone looks now the way to the goal; and how to play. While it is open the player stands still, and pushes do not count
- With `?dev` at the end of its address the page is in the developer mode: it shows how fast the player runs, the steps a second, and the most of both in this match, which a tap on them begins again; what the sensors say, "Ball to me", which brings the ball to the feet of the player, "Penalty" and "Free kick", which give one at once, and the knobs: the field; who plays, everybody, only the player with the goalkeepers, or only the player; how fast Blitzen and the goalkeepers are, and how often they tackle from behind, how hard a push must be, how fast the shots are, how far they scatter, and how much the ball slows the player down. The knobs work only there; "Copy the last 30 seconds" copies the signals, to tune the limits by, and they stay on the phone until they are pasted somewhere
- The crowd murmurs, louder as the ball nears the goal, groans when a shot is saved, hits a post, or just misses, and roars at a goal; the ball is heard from the side where it is. The sound is turned off in the settings
- After a shot its speed is shown, and the best one is kept

In the code:

- `npm install` in the folder above, then `npm run build`: makes `index.html`, everything inside
- `npm test`: the sensors with made-up signals, the ball, then the whole page in Chrome with a simulated phone
- `src/`: `sensors.js` the steps, the pushes, and the look; `play.js` the fields, the ball, the goals, the goalkeepers, the teammate, and the opponent; `stadium.js` and `characters.js` the 3D, by [three.js](https://github.com/mrdoob/three.js); `main.js` the page; `sound.js` the sounds
- `sounds/`: the [recordings](sounds/README.md), with their sources
