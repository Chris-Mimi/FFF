/**
 * Matches exercise names found in section content text against the exercise database.
 * Returns exercises that have reference material attached — a video_url, a written
 * description, or both — so the Movement Info bar can surface them without the coach
 * having to open the Movement Library or copy the text into the workout.
 */

export interface MatchedExerciseInfo {
  exerciseName: string;          // Display name or name from DB
  videoUrl: string | null;       // The video URL, when one is attached
  description: string | null;    // The written description, when one is attached
  lineIndex: number;             // Which line in the content it was found on
}

interface BenchmarkLike {
  description?: string;
  exercises?: string[];
}

export interface SectionLike {
  content: string;
  benchmarks?: BenchmarkLike[];
  forge_benchmarks?: BenchmarkLike[];
}

interface ExerciseRecord {
  name: string;
  display_name?: string;
  video_url: string | null;
  description?: string | null;
}

interface ExerciseEntry {
  name: string;
  displayName: string;
  videoUrl: string | null;
  description: string | null;
}

/**
 * Scan section content for exercise names that exist in the exercises database
 * and have reference material. Returns matched exercises sorted by line order.
 *
 * Matching logic:
 * - Splits content by lines
 * - Strips bullet markers (*, -, numbers) and leading whitespace
 * - Strips trailing rep/set info (e.g., "3x10", "@ 70%", "(each side)")
 * - Matches against exercise name and display_name (case-insensitive)
 * - Only returns exercises that have a video_url OR a non-empty description
 */
export function matchSectionExercises(
  content: string,
  exercises: ExerciseRecord[]
): MatchedExerciseInfo[] {
  if (!content?.trim() || !exercises?.length) return [];

  // Pre-build a lookup map: lowercase name -> exercise (with reference material)
  const exerciseMap = new Map<string, ExerciseEntry>();

  for (const ex of exercises) {
    const description = ex.description?.trim() || null;
    // Skip exercises with nothing to show — no video and no written description.
    if (!ex.video_url && !description) continue;

    const entry: ExerciseEntry = {
      name: ex.name,
      displayName: ex.display_name || ex.name,
      videoUrl: ex.video_url,
      description,
    };

    // Index by both name and display_name (lowercase)
    exerciseMap.set(ex.name.toLowerCase(), entry);
    if (ex.display_name) {
      exerciseMap.set(ex.display_name.toLowerCase(), entry);
    }
  }

  if (exerciseMap.size === 0) return [];

  const lines = content.split('\n');
  const matched: MatchedExerciseInfo[] = [];
  const seen = new Set<string>(); // Avoid duplicates if same exercise on multiple lines

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Strip bullet markers: "* ", "- ", "1. ", "1) "
    let cleaned = line.replace(/^\s*(?:[*\-]\s*|\d+[.)]\s*)/, '').trim();
    if (!cleaned) continue;

    // Strip leading rep/set prefixes
    // e.g., "3x Back Squat" -> "Back Squat"
    // e.g., "5x3 Deadlift" -> "Deadlift"
    cleaned = cleaned
      .replace(/^\d+x\d*\s+/i, '')          // 3x Back Squat, 5x3 Deadlift
      .replace(/^\d+\s*(?:reps?|sets?)\s+/i, '') // 3 sets Back Squat
      .trim();

    // Strip trailing rep/set/percentage info
    // e.g., "Deadlift 3x5 @ 80%" -> "Deadlift"
    // e.g., "Box Jumps (24in)" -> "Box Jumps"
    cleaned = cleaned
      .replace(/\s+\d+x\d+.*$/i, '')        // 3x10, 5x5 @ 70%
      .replace(/\s+\d+\s*(?:reps?|sets?).*$/i, '') // 10 reps, 3 sets
      .replace(/\s*@\s*\d+%.*$/i, '')        // @ 80%
      .replace(/\s*\([^)]*\)\s*$/, '')       // (each side), (24in)
      .replace(/\s+x\s*\d+.*$/i, '')         // x 10
      .trim();

    // Try exact match first (most reliable). An empty `cleaned` (e.g. the whole line was
    // "(10 Lunge Walking)") falls through to the partial match on the raw line (S433).
    const exactMatch = cleaned ? exerciseMap.get(cleaned.toLowerCase()) : undefined;
    if (exactMatch && !seen.has(exactMatch.name.toLowerCase())) {
      seen.add(exactMatch.name.toLowerCase());
      matched.push({
        exerciseName: exactMatch.displayName,
        videoUrl: exactMatch.videoUrl,
        description: exactMatch.description,
        lineIndex: i,
      });
      continue;
    }

    // Partial match: an exercise name appears somewhere in the line (e.g. a
    // multi-movement line like "KB Dead Bug, Plank" or "3x Back Squat").
    // Use the original line (lowered) so stripping didn't remove parts of the
    // name (e.g. "(SU)"). Collect EVERY word-boundary match, then accept them
    // longest-first and skip any that overlap an already-accepted span. This
    // makes the most specific name win ("KB Dead Bug" beats "Dead Bug") and lets
    // a single line surface more than one movement. (S384)
    const lineLower = line.toLowerCase();
    // S433: brackets and sentence punctuation count as boundaries too — "(10 Lunge Walking)"
    // and "Lunge Walking." were dropped, while the Planner counted them.
    const boundaryChar = /[\s,;:\-–—/|()[\].!?+&]/;
    const candidates: { idx: number; len: number; entry: ExerciseEntry }[] = [];
    for (const [key, entry] of exerciseMap) {
      // Only match exercise names at least 4 chars (avoid false positives like "Row")
      if (key.length < 4) continue;
      // Check every occurrence, not just the first — an early one inside a longer word
      // must not hide a valid later one.
      for (let idx = lineLower.indexOf(key); idx !== -1; idx = lineLower.indexOf(key, idx + 1)) {
        const charBefore = idx > 0 ? lineLower[idx - 1] : ' ';
        const charAfter = idx + key.length < lineLower.length ? lineLower[idx + key.length] : ' ';
        if (!boundaryChar.test(charBefore) || !boundaryChar.test(charAfter)) continue;
        // Keep every hit: the first may sit inside a longer name while a later one stands
        // alone — "Pull-Up Strict - weighted (Sc1: Pull-Up Strict)". `seen` removes repeats.
        candidates.push({ idx, len: key.length, entry });
      }
    }
    candidates.sort((a, b) => b.len - a.len); // longest (most specific) first
    const claimed: Array<[number, number]> = [];
    for (const c of candidates) {
      const end = c.idx + c.len;
      if (claimed.some(([s, e]) => c.idx < e && end > s)) continue; // overlaps a longer match
      // Claim before the duplicate check, so a repeat doesn't expose a shorter name inside it.
      claimed.push([c.idx, end]);
      if (seen.has(c.entry.name.toLowerCase())) continue;
      seen.add(c.entry.name.toLowerCase());
      matched.push({
        exerciseName: c.entry.displayName,
        videoUrl: c.entry.videoUrl,
        description: c.entry.description,
        lineIndex: i,
      });
    }
  }

  return matched;
}

/**
 * Scan ALL sections' content for exercise names with reference material.
 * Returns a deduplicated list of matched exercises.
 */
export function matchAllSectionsExercises(
  sections: SectionLike[],
  exercises: ExerciseRecord[]
): MatchedExerciseInfo[] {
  if (!sections?.length || !exercises?.length) return [];

  // Combine all section content into one string for matching. Attached benchmarks / forge
  // benchmarks keep theirs outside `content`. Use the exercise list (exact library names);
  // the workout text only when there is no list — "DB Hang Clean to Overhead" in the text
  // would otherwise surface the barbell Hang Clean (S451).
  const allContent = sections
    .flatMap(s => [
      s.content,
      ...[...(s.benchmarks ?? []), ...(s.forge_benchmarks ?? [])].flatMap(b =>
        b.exercises?.length ? b.exercises : [b.description ?? '']
      ),
    ])
    .join('\n');
  return matchSectionExercises(allContent, exercises);
}
