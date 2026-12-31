"""Export timeline clips from the open Resolve timeline as muted single files.

Per batch, set TRACK, FIRST_TC (start of the first clip) and NAMES (left to right).
No "/" in names. Run: /opt/homebrew/bin/python3 scripts/video-clips/export_clips.py
"""
import os
import sys
import time

sys.path.append("/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Scripting/Modules")
import DaVinciResolveScript as dvr

TRACK = 7
FIRST_TC = (1, 19, 37, 17)
OUT = os.path.expanduser("~/Movies/Forge Security Cam clips Low qual")
NAMES = [
    "DB Devil's Press",
    "Burpee Lateral over KB-DB",
    "DB Double Hang Power Clean to Overhead",
    "Box Jump",
    "DB Thruster",
    "DB Floor Press",
    "DB Goblet Squat",
    "DB Deadlift",
    "DB Deficit Push-up",
    "DB Reverse Lunge",
]

resolve = dvr.scriptapp("Resolve")
if not resolve:
    sys.exit("NO CONNECTION")
project = resolve.GetProjectManager().GetCurrentProject()
timeline = project.GetCurrentTimeline()
if project.GetName() != "Security cam YT clips" or project.IsRenderingInProgress():
    sys.exit("Wrong project open, or Resolve is already rendering")

fps = round(float(timeline.GetSetting("timelineFrameRate")))
h, m, s, f = FIRST_TC
first = ((h * 60 + m) * 60 + s) * fps + f
clips = [c for c in timeline.GetItemListInTrack("video", TRACK) if c.GetStart() >= first]
if len(clips) != len(NAMES) or clips[0].GetStart() != first:
    sys.exit(f"Timeline changed: {len(clips)} clips found")

os.makedirs(OUT, exist_ok=True)
existing = [n for n in NAMES if os.path.exists(os.path.join(OUT, n + ".mp4"))]
if existing:
    sys.exit(f"Already there, not overwriting: {existing}")

old_format = project.GetCurrentRenderFormatAndCodec()
old_mode = project.GetCurrentRenderMode()
jobs = []
try:
    if not project.SetCurrentRenderFormatAndCodec("mp4", "H264"):
        sys.exit("Could not choose MP4 / H.264")
    project.SetCurrentRenderMode(1)  # one file per job
    for name, clip in zip(NAMES, clips):
        ok = project.SetRenderSettings({
            "SelectAllFrames": False,
            "MarkIn": int(clip.GetStart()),
            "MarkOut": int(clip.GetEnd()) - 1,
            "TargetDir": OUT,
            "CustomName": name,
            "ExportVideo": True,
            "ExportAudio": False,
            "FormatWidth": 1920,
            "FormatHeight": 1080,
        })
        job = project.AddRenderJob() if ok else None
        if not job:
            sys.exit(f"Could not queue {name}")
        jobs.append(job)

    if not project.StartRendering(jobs, False):  # only these jobs, not the one already queued
        sys.exit("Rendering did not start")
    deadline = time.time() + 240
    while project.IsRenderingInProgress() and time.time() < deadline:
        time.sleep(1)
    for name, job in zip(NAMES, jobs):
        print(name, project.GetRenderJobStatus(job))
finally:
    if not project.IsRenderingInProgress():
        for job in jobs:  # only the jobs created here
            project.DeleteRenderJob(job)
        project.SetCurrentRenderFormatAndCodec(old_format["format"], old_format["codec"])
        project.SetCurrentRenderMode(old_mode)
    print("jobs left in the queue:", len(project.GetRenderJobList() or []))
