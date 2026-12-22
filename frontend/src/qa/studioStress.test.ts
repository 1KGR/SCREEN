import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  auditScriptCompleteness,
  generateBatchScreenplayBlocks,
} from '../ai/hybridStudioRouter';
import {
  blocksToFdxXml,
  blocksToFountain,
  buildBoundScriptHtml,
  parseFountainToBlocks,
} from '../cinema/cinemaStudioEngine';
import { chunkScenesForAi, parseRawTreatment } from '../utils/treatmentParser';
import { compileFirstTakeFromRaw, renderVaultBindHtml } from '../studio/firstTakePipeline';
import { loadWriterMemory, runCelluloidVerdict } from '../studio/pulseArcEngine';
import { buildStoryPulseMetrics } from '../studio/storyPulseEngine';
import { buildWorldBookCharacters } from '../studio/worldBookEngine';
import type { DraftBlock } from '../studio/scriptCraftEngine';
import {
  CORRUPTED_LLM_JSON_WITH_FENCES,
  ONE_PARAGRAPH_HALF_DONE_SEED,
  ROUND_TRIP_BOUND_PACKAGE,
  THIRTY_FOUR_SCENE_TANGLISH_TREATMENT,
  UNHEADED_LLM_PROSE,
} from './studioStressFixtures';

describe('Dr.Screenplay Principal QA Stress Scenarios', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Scenario A: parses all 34 mixed EN/Tamil/Tanglish scenes cleanly in batches with zero WorldBook leaks', () => {
    const parsed = parseRawTreatment(THIRTY_FOUR_SCENE_TANGLISH_TREATMENT);
    expect(parsed.scenes.length).toBe(34);
    expect(parsed.scenes[0].normalizedSlugline).toContain('EXT. KOVIL');
    expect(parsed.scenes[16].normalizedSlugline).toContain('MANDAPAM HALL');

    const batches = chunkScenesForAi(parsed.scenes, 6);
    expect(batches.length).toBe(6); // 6+6+6+6+6+4 = 34 without truncation
    expect(batches.flat().length).toBe(34);

    // Verify completeness audit flags leaked scene headings if passed as characters
    const audit = auditScriptCompleteness(
      parsed.scenes.map((s) => ({
        id: s.id,
        sceneNumber: String(s.sceneNumber),
        slugline: s.normalizedSlugline,
        summary: s.treatmentText,
      })),
      ['DHARUN', 'NIKITHA', 'SC 17. INT. MANDAPAM HALL']
    );
    expect(audit.totalScenes).toBe(34);
    expect(audit.characterLeakWarnings).toEqual(['SC 17. INT. MANDAPAM HALL']);
  });

  it('Scenario B: flags 1-paragraph half-done seed & falls back cleanly without inventing fake cast names', async () => {
    const parsed = parseRawTreatment(ONE_PARAGRAPH_HALF_DONE_SEED);
    expect(parsed.scenes.length).toBe(1);

    const scenes = parsed.scenes.map((s) => ({
      id: s.id,
      sceneNumber: String(s.sceneNumber),
      slugline: s.normalizedSlugline,
      summary: s.treatmentText,
    }));

    const audit = auditScriptCompleteness(scenes);
    expect(audit.isHalfDone).toBe(true);
    expect(audit.readinessScore).toBeLessThan(100);

    // Fail all network providers -> deterministic fallback preserves original text without hallucinating cast
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('OFFLINE')));
    const res = await generateBatchScreenplayBlocks(scenes, {
      providerOrder: ['ollama', 'gemini'],
    });
    expect(res.providerUsed).toBe('deterministic-fallback');
    expect(res.blocks.some((b) => b.type === 'slugline')).toBe(true);
    expect(res.blocks.map((b) => b.text).join(' ')).toContain('Vikram');
    expect(res.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('Scenario C: repairs corrupted fenced JSON, fails over on 429/unheaded prose, and preserves Tanglish', async () => {
    const fetchMock = vi
      .fn()
      // 1. Gemini returns HTTP 429 rate-limit
      .mockResolvedValueOnce(new Response('Rate limited', { status: 429 }))
      // 2. Ollama returns unheaded prose (triggers warning + retry)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: { content: UNHEADED_LLM_PROSE } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      // 3. Odysseus returns markdown-fenced JSON with lowercase cues
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: CORRUPTED_LLM_JSON_WITH_FENCES } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    vi.stubGlobal('fetch', fetchMock);

    const res = await generateBatchScreenplayBlocks(
      [
        {
          id: 'sc1',
          sceneNumber: '1',
          slugline: 'EXT. HARBOUR JETTY - NIGHT',
          summary: 'Vikram opens the ticking brass box.',
        },
      ],
      {
        geminiApiKey: 'test-key',
        odysseusBaseUrl: 'http://127.0.0.1:8080',
        providerOrder: ['gemini', 'ollama', 'odysseus'],
        preserveNativeSlang: true,
      }
    );

    expect(res.providerUsed).toBe('odysseus');
    expect(res.warnings).toHaveLength(2);
    expect(res.blocks[0]).toEqual({
      type: 'slugline',
      text: 'INT. HARBOUR JETTY - NIGHT',
    });
    expect(res.blocks[2]).toEqual({ type: 'character', text: 'VIKRAM' });
    expect(res.blocks[4]).toEqual({
      type: 'dialogue',
      text: 'Deii... indha boat la engine eh illa!',
    });
  });

  it('Scenario D: round-trips Script -> .fountain -> .fdx XML -> 6-part Bound Script HTML with 12A/OMITTED & Nolan Red', () => {
    const blocks = ROUND_TRIP_BOUND_PACKAGE.scenes.flatMap((s) => s.blocks ?? []);
    const fountain = blocksToFountain(blocks);
    expect(fountain).toContain('EXT. HARBOUR JETTY - NIGHT');
    expect(fountain).toContain('VIKRAM');

    const reparsed = parseFountainToBlocks(fountain);
    expect(reparsed.some((b) => b.type === 'slugline')).toBe(true);

    const fdx = blocksToFdxXml(reparsed, ROUND_TRIP_BOUND_PACKAGE.title);
    expect(fdx).toContain('<FinalDraft');
    expect(fdx).toContain('<Paragraph Type="Scene Heading">');
    expect(fdx).toContain('<Paragraph Type="Character">');

    const html = buildBoundScriptHtml(ROUND_TRIP_BOUND_PACKAGE, {
      easyReadScreenPreview: false,
    });
    // Verify 6-part order markers + A/B numbering + OMITTED + Nolan Red stock
    expect(html).toContain('HARBOUR SIGNAL');
    expect(html).toContain('LOGLINE &amp; SYNOPSIS');
    expect(html).toContain('CHARACTER SKETCHES');
    expect(html).toContain('ONE-LINE ORDER');
    expect(html).toContain('5 · TREATMENT');
    expect(html).toContain('6 · SCREENPLAY');
    expect(html).toContain('12A');
    expect(html).toContain('12B');
    expect(html).toContain('OMITTED');
    expect(html).toContain('CONFIDENTIAL — DO NOT COPY');
  });

  it('Scenario E: SlateMarks FirstTake + PulseArc Verdict + 6-part VaultBind CrimsonVault export', () => {
    const project = compileFirstTakeFromRaw(
      'INT. KOVIL COURTYARD - NIGHT\n\nRain pools around brass lamps. Dharun waits.',
      { title: 'MANDAPAM', writer: 'KGR', director: 'KGR' }
    );
    expect(project.oneLineOrder.length).toBe(2);
    expect(project.characters).toEqual([]);

    const verdict = runCelluloidVerdict(project.blocks, loadWriterMemory());
    expect(verdict.craftScore).toBeGreaterThan(0);
    expect(verdict.sceneAudits.length).toBeGreaterThanOrEqual(1);

    const html = renderVaultBindHtml(project, 'crimson-vault', { easyReadScreen: false, recipientTag: 'UNIT-01' });
    expect(html).toContain('1 · Title & Director');
    expect(html).toContain('6 · Screenplay');
    expect(html).toContain('CrimsonVault (Anti-Leak)');
    expect(html).toContain('COPY: UNIT-01');
  });

  it('Scenario F: StoryPulse natural runtime + WorldBook OCR cast merge', () => {
    const shortBlocks: DraftBlock[] = [];
    for (let i = 1; i <= 10; i++) {
      shortBlocks.push(
        { id: `s-${i}`, kind: 'slugline', text: `INT. ROOM ${i} - NIGHT`, sceneNumber: String(i) },
        { id: `a-${i}`, kind: 'action', text: 'Dharun checks the brass key quietly.', sceneNumber: String(i) },
        { id: `c1-${i}`, kind: 'character', text: i % 2 === 0 ? 'A I Y A A' : 'A1 YAA', sceneNumber: String(i) },
        { id: `d-${i}`, kind: 'dialogue', text: 'Seekiram vaa!', sceneNumber: String(i) }
      );
    }
    shortBlocks.push({ id: 'cue-leak', kind: 'character', text: 'WIDE', sceneNumber: '10' });

    const pulse = buildStoryPulseMetrics(shortBlocks);
    // 10 very short scenes (~9 words each) must stay proportional (~1.0 min), never padded to 4+ min
    expect(pulse.totalMinutes).toBeLessThan(2.5);

    const chars = buildWorldBookCharacters(shortBlocks);
    expect(chars.map((c) => c.name)).toEqual(['AIYAA']);
  });
});
