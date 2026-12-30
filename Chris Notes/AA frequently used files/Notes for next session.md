This document is only for Chris and should NEVER be read by Claude. 
It should be committed and pushed as all other changes are.

This document is a template with headings to show me where the issue is or where the improvement needs to be, or simply reminders for me as I'm working on other thoings and I have an idea. Headings appear inside "#". If they are not followed by a "*" and text, ignore them, otherwise, read the text and act accordingly.

# Mobile URL #
http://192.168.178.75:3000



# FIRST. FIX BUGS MAKE IMPROVEMENTS #
# Coach Login #
* Mimi's iPhone copy/paste & delete function
* Box WiFi: Mac gets IPv6-only (no IPv4), dev sites (GitHub/Supabase/Vercel/Resend) unreachable. PC on same box WiFi works fine. At home all works. Debug next time at the box — see `SESSION-HANDOFF-S303-DNS-issue.md` for diagnostic history.
* Auto-compact info: My alerts are estimates. You can check the real figure at any time by typing "/context" directly into the chat
* IDEA: Put names of booked athletes in Whiteboard Intro so they also go into Google Calendar or find another way to register them in Google Calendar.
* iphone bug (I think) Coach-side: Workouts search box: Mimi can't type anything in the search box
* Mimi couldn't add a trial athlete
* Mimi's phone when scrolling selects a workout and copies it over anotehr workout and we have no way of getting the workout back.
* What I meant: the review file is a copy of the descriptions as they were today. If you change a description in the app, the file won't change by itself. When you want it up to date, say "refresh the review file" and I'll rebuild it. 
* Edit all of the Online clips which I filmed at the box for the exercise movements in the app
* Some members who are parked are still showing up in the Athletes list on Workouts page.
* Bear Crawl chase around the ring (battle rope), WB Squat Carries
* Kids 1.7, 27.7 31.7 needs exercises
* And now you asked me to allow reading the .json file. & allow grep
* I am missing some kids workouts from October, check the security cams and fill them in
* "Add the scores from the Run 5km Speed Test workouts to Split Times." This is an example command for the Split Times tab in Toolkit.
* Toolkit: Split Times: Create a new task for 3 mins SkiErg, Rower & Airbike and add the scores from 
Athletes app: Give me the possibility to send Athletes who pay for the app a message.
* Parked athletes shouldn't appear as athletes to select in the Session Management or 
* NOTE: Eufy clip saved to Mac: Foam roller movements from 10.06.26 to sav e to YT and then link in app exercises.
Need DOB: Engels Frida, Frieda Stromer, Leopold Wischhöfer, Nico Enzmann, 
Ask Mimi Silvia Maritati (Diapers & Dumbbells?)
* Review what the section filter chips do in the Workouts page. 
* Look at this workout in Google Cal for M-Up ideas, drills etc from Harriet Roberts "CFH WOD 1 Bar Muscle-Ups/Kip progressions #8"
* Workouts 
* Ask Claude how good would he be at reading the Planner, Workouts page and planning a workout based on movements we haven't done for a while.
* Clicking on 10-card should open the 10-card modal in Members
* Ask Claude about Ionos web hosting etc
* Start work on security cam video to replace video clips in the app (Devil's press etc) - Ask CLaude to give me a list (he already made a script) of clips which won't play in the app without opening in a new page so I can do those first. 
* Is there a way of republishing all the Workouts in teh app so that the Google Cal entries match exactly? - yes, Claude wrote a script to just change the titles in Google Cal
* CHECK today's 30.12 workouts to see how they will be ranked
* Note to self: Courses I paid for to check out: Rick Beato, Ashlee Young, Kononov (stretching, hips etc)
* Next do a sweep to make sure that any exercises which appear in any WOD/Strength/Skill etc section also appear in the Workout Name. This does NOT mean that the exercise appears in full, I just want to be sure that any movements we did show in the title so I can scan it easily. FOr example, this week we did this workout Name: "Bench Press Negatives, DB Snatch, BJ, WB Shot" then I can see at a glance which main exercises we did when planning or reviewing. I don't need Warm-ups & Cool Downs



* At-Risk put the list in order from most recent to least recent attendance
* 
* Michi asked about a way to search past workouts in the AThlete App


* One thing I'd flag for later (not now): the parallel-session "move" still loses the athlete's whiteboard score for that day (the re-add doesn't carry it over) — only their PR is now safe. A proper one-click "move booking that keeps the score" is the real cure, but that's a feature, not a bug fix. Want me to note it in the memory bank for a future session? - I don't understand, explain in simple terms.
* 

When the problem next happens — here's exactly what to do:

Open Terminal (or use a Terminal window that's already open — don't try to launch new apps when the system is jammed)
Type: ~/mac-incident-data/capture.sh and press Enter
Takes ~10 seconds; outputs a timestamped file
Then do your usual recovery (Cmd+Option+Esc or hard restart)
Next session, tell me to read the incident file and we'll compare it to the baseline

* Exercise library: 
* review the rep max calculator to show clearer percentages
* 

* Why doesn't the data integrity sql catch things like this?
* 
* How it works/info/help file like in Planner
* Review and check how DNF is displayed and used in the athlete leaderboard.

# Coach library #

# Workout Library tab (coach) #
Integration with website


Athlete login:

 # Edit Workout Modal (coach) #
Once athletes start registering, you can re-run this script anytime to check the state:
npx tsx scripts/check-whiteboard-name-conflicts.ts

  # Publish Workout Modal (coach) #
 IMPROVEMENTS/Bug Fixes:

 # Exercises tab (coach) #
 IMPROVEMENTS/Bug Fixes:

# Analysis page

# Calendar View #
*

# Athlete Published Workouts Page #
Should only show the days on which athlete has attended a workout. For example, if athletes have not attended a workout on a day, the day should not be displayed.

# Athlete Leaderboard Page #

# Member Management Page #

- 🟢 HELPFUL NOTES:
* Planning Grid terminology: the filled marker is a "coverage dot" (solid colored circle with a check = "this was covered that week"; the dashed empty one is the "planning circle" for future weeks). I'll use "coverage dot" precisely from here on.

