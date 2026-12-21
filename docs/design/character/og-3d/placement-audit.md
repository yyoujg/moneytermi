# Character placement audit

Audited on 2026-11-24 against repository HEAD `05196d1` and the user's corrections. Earlier agent-created snapshots are not proof that a mascot existed originally. The user explicitly confirmed that mission lists had no character.

## Removed additions

| Surface | Original evidence | Current result |
| --- | --- | --- |
| Mission lists and period reward cards | User correction; original mission screen | No mascot |
| Word definition and example | Original `WordCardScreen.tsx` and `WordMeaningCard.tsx` have no character image | No mascot or character speech tail |
| Word answer feedback | No original character in word study or lesson feedback | No mascot or character speech tail |
| Per-word completion | Added during the word flow redesign; original word study has no character | No mascot or empty artwork circle |
| Streak celebration | Original `StreakCelebration.tsx` uses `StreakIcon`, not an otter | Original flame symbol restored; calendar, animation and music retained |
| Course banner, league intro, badge headings, review prompts/completion and empty states | No matching original character location | Earlier removals verified |

The unused `BrandArtwork` wrapper and runtime streak-otter animation were removed so these additions are not mounted or shipped through those paths.

## Later user-approved additions

On 2026-11-24 the user explicitly requested a character and a matching bottom button position on the three pictured pre-learning screens. Only these empty states now use the existing `lesson`, `quiz` and `review` poses. A learned lesson without situation questions and a cleared review state remain character-free. The earlier removals on other screens remain in effect.

## Preserved original roles

| Surface | Original evidence |
| --- | --- |
| Welcome question | `App.tsx` has the 96px idle otter |
| Learning path | `CourseScreen.tsx` has `STEP_BUDDIES` and `data-step-buddy` at the same path positions |
| Quiz question and grading | `QuizScreen.tsx` selects explain/cheer/defeat otters for the question |
| Lesson-check question | `LessonCheckScreen.tsx` has the explain otter beside the question |
| Quiz completion | `LearningCompletionScreen.tsx` has a 128px cheer otter |
| Mission completion | `PointCelebration.tsx` has a cheer otter |
| League promotion artwork | `StageGlyph.tsx` uses the original illustrated league scenes containing otters |
| Loading and lesson transition | `LoadingScreen.tsx` and `LessonIntroScreen.tsx` use the original study otter |
| Splash | Original `public/splash/splash.svg` contains an otter |
| Profile avatar and avatar selector | Original `ProfileAvatar.tsx` renders the existing otter profile choices |
| Shared brand illustration | Original `lib/share.ts` uses the existing illustrated OG image; keep this brand-image role without adding a separate mascot overlay |

Original splash, loading, league and OG artwork were rendered for visual verification in [original-artwork.png](../../../../screenshots/og-original-character-audit-20261124/original-artwork.png). Decorative/stat/navigation icons remain icons, including the approved two-eyed piggy-bank object.
