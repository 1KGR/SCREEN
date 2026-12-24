import React, { useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Film } from 'lucide-react';

interface CinemaLearnTabProps {
  onTryInDraftRoom?: (templateText: string) => void;
}

interface CraftLesson {
  id: string;
  tag: 'BASICS' | 'WRITING' | 'STRUCTURE' | 'DIRECTING';
  title: string;
  plainMeaning: string;
  badExample: string;
  goodExample: string;
  whyItWorks: string;
  starterSnippet: string;
}

const LESSONS: CraftLesson[] = [
  {
    id: 'story-vs-screenplay',
    tag: 'BASICS',
    title: 'Story vs. Screenplay (What the Camera Sees)',
    plainMeaning:
      'A Story tells what happens in your head. A Screenplay only writes what the camera can SEE and the mic can HEAR.',
    badExample: 'Dharun feels heartbroken and thinks about his past mistake.',
    goodExample:
      'Dharun stares at the wedding invitation. His thumb creases the gold border until it tears.',
    whyItWorks:
      'Actors cannot act "thinks". A physical action with a prop instantly shows emotion on screen.',
    starterSnippet:
      'INT. VERANDA - NIGHT\nDharun stares at the unopened envelope. His fingers tremble slightly before he slides it under the door.',
  },
  {
    id: 'anatomy-of-scene',
    tag: 'WRITING',
    title: 'Anatomy of a Scene (Slugline → Action → Dialogue)',
    plainMeaning:
      'Every scene needs 3 ingredients: WHERE/WHEN (Slugline), WHAT WE SEE (Action), and WHO SPEAKS (Character + Dialogue).',
    badExample: 'In the temple at night Dharun asks Nikitha why she came.',
    goodExample:
      'EXT. KOVIL COURTYARD - NIGHT\nRain hits the stone steps.\nDHARUN\nNee yen inga vandha?',
    whyItWorks:
      'Crew immediately knows it is an outdoor night shoot (lighting/generator needed) and actors see their exact lines.',
    starterSnippet:
      'EXT. KOVIL COURTYARD - NIGHT\nOil lamps flicker in the wind. Dharun steps into the doorway.\nDHARUN\nNee yen inga vandha?',
  },
  {
    id: 'subtext-dialogue',
    tag: 'WRITING',
    title: 'Subtext: Saying It Without Saying It',
    plainMeaning:
      'Real people rarely say "I am angry at you." They talk around it — the tension lives underneath the words.',
    badExample: 'NIKITHA: I am very angry because you lied to me yesterday.',
    goodExample: 'NIKITHA: Coffee aariduchu. Nethu sonna maari ellam ippo maariduchu pola.',
    whyItWorks:
      'Subtext makes the audience lean forward and read the character’s face instead of being spoon-fed.',
    starterSnippet:
      'INT. TEA STALL - MORNING\nNikitha stirs her glass without drinking.\nNIKITHA\nCoffee aariduchu. Nethu sonna maari ellam ippo maariduchu pola.',
  },
  {
    id: 'interval-vs-3act',
    tag: 'STRUCTURE',
    title: 'Classic 3-Act vs. Indian Interval Structure',
    plainMeaning:
      'Hollywood uses a smooth midpoint; Indian cinema builds to a high-voltage Interval Bang that flips the whole second half.',
    badExample: 'Scene 1 to Scene 20 have the same calm energy with no major reversal.',
    goodExample:
      'Midpoint (Interval): The hero realizes the person helping him is actually the mastermind.',
    whyItWorks:
      'A sharp midpoint reversal resets audience curiosity so the second half feels faster than the first.',
    starterSnippet:
      'INT. MANDAPAM HALL - NIGHT\nThe lights cut out. When the generator kicks back in, the brass key is missing from the table.',
  },
  {
    id: 'rule-180',
    tag: 'DIRECTING',
    title: 'The 180° Axis Rule (Never Confuse Eyelines)',
    plainMeaning:
      'Draw an imaginary line between two talking actors. Keep all your cameras on ONE side of that line.',
    badExample: 'Cam A shoots from the left, Cam B jumps to the opposite side — actors look like they face the same way.',
    goodExample: 'Keep both Cam A (35mm) and Cam B (85mm OTS) on the same side of the red axis line in MarkStage.',
    whyItWorks:
      'The audience’s brain stays oriented in the room without conscious effort.',
    starterSnippet:
      'INT. ROOM - DAY\nDharun sits screen-left. Nikitha stands screen-right by the window. Neither looks away.',
  },
];

export const CinemaLearnTab: React.FC<CinemaLearnTabProps> = ({ onTryInDraftRoom }) => {
  const [activeId, setActiveId] = useState<string>(LESSONS[0].id);
  const [completed, setCompleted] = useState<Record<string, boolean>>({});

  const active = LESSONS.find((l) => l.id === activeId) ?? LESSONS[0];
  const doneCount = Object.values(completed).filter(Boolean).length;

  const markDone = (id: string) => setCompleted((prev) => ({ ...prev, [id]: true }));

  return (
    <div className="min-h-screen bg-[#06080B] p-6 text-[#F2EFE9] space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1C222B] pb-4">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-[#E5A93B]">
            Learn · Zero-to-Director Micro-Academy
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#F2EFE9]">
            Screenplay &amp; Directing Essentials
          </h2>
        </div>
        <div className="rounded-md border border-[#2C2C2E] bg-[#161618] px-3 py-1.5 font-hud text-xs text-[#FDB833]">
          {doneCount} / {LESSONS.length} Completed
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Lesson List */}
        <aside className="lg:col-span-4 space-y-2">
          {LESSONS.map((lesson) => {
            const isSel = lesson.id === active.id;
            const isDone = Boolean(completed[lesson.id]);
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => setActiveId(lesson.id)}
                className={`w-full rounded-xl border p-3.5 text-left transition ${
                  isSel
                    ? 'border-[#E5A93B] bg-[#E5A93B]/10'
                    : 'border-[#1C222B] bg-[#0C0F14] hover:border-[#2E3746]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-hud text-[10px] uppercase tracking-wider text-[#FDB833]">
                    {lesson.tag}
                  </span>
                  {isDone && <CheckCircle2 className="h-3.5 w-3.5 text-[#FDB833]" />}
                </div>
                <div className="mt-1 text-xs font-semibold text-[#F2EFE9]">{lesson.title}</div>
              </button>
            );
          })}
        </aside>

        {/* Right: Active Visual Lesson Card */}
        <section className="lg:col-span-8 rounded-xl border border-[#1C222B] bg-[#0C0F14] p-6 space-y-5">
          <div className="space-y-1.5 border-b border-[#1C222B] pb-4">
            <div className="inline-flex items-center gap-1.5 font-hud text-[10px] uppercase tracking-wider text-[#E5A93B]">
              <BookOpen className="h-3.5 w-3.5" /> {active.tag}
            </div>
            <h3 className="text-xl font-semibold text-[#F2EFE9]">{active.title}</h3>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">{active.plainMeaning}</p>
          </div>

          {/* Don't Write vs. Write Like a Director */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-[#E05A4F]/35 bg-[#E05A4F]/5 p-4 space-y-2">
              <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[#E05A4F]">
                Avoid (Unfilmable / Flat)
              </div>
              <p className="font-script text-xs text-[#FCA5A5] whitespace-pre-line">
                {active.badExample}
              </p>
            </div>

            <div className="rounded-lg border border-[#FDB833]/40 bg-[#FDB833]/8 p-4 space-y-2">
              <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[#FDB833]">
                Cinema Standard (Shootable)
              </div>
              <p className="font-script text-xs text-[#E2E8F0] whitespace-pre-line">
                {active.goodExample}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-[#1C222B] bg-[#06080B] p-4 text-xs text-[#CBD5E1]">
            <strong className="text-[#E5A93B]">Why it works: </strong>
            {active.whyItWorks}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1C222B] pt-4">
            <button
              type="button"
              onClick={() => markDone(active.id)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#FDB833]/50 bg-[#FDB833]/10 px-3.5 py-2 text-xs font-medium text-[#FDB833]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {completed[active.id] ? 'Completed' : 'Mark Lesson Complete'}
            </button>

            {onTryInDraftRoom && (
              <button
                type="button"
                onClick={() => {
                  markDone(active.id);
                  onTryInDraftRoom(active.starterSnippet);
                }}
                className="inline-flex items-center gap-2 rounded-md bg-[#E5A93B] px-4 py-2 text-xs font-semibold text-[#06080B] hover:brightness-110"
              >
                <Film className="h-3.5 w-3.5" />
                Try This Template in DraftRoom
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
