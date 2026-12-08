import { describe, expect, it } from "vitest";
import { computeDofClient, DOF_QUICK_PRESETS } from "./optics";
import { formatDistance } from "./units";
import { transliterateLastWord } from "./phonetic";

describe("computeDofClient & units", () => {
  it("shrinks FOV and total DoF when moving from 35mm to 85mm", () => {
    const wide = computeDofClient("alexa35", 35, 2.8, 3.0);
    const tele = computeDofClient("alexa35", 85, 2.8, 3.0);
    expect(tele.fov_horizontal_deg).toBeLessThan(wide.fov_horizontal_deg);
    expect(tele.total_dof_m!).toBeLessThan(wide.total_dof_m!);
  });

  it("computes custom sensor crop factor and 35mm equivalent focal length", () => {
    const custom = computeDofClient("custom", 50, 2.0, 2.5, 18, 12);
    expect(custom.crop_factor).toBe(2);
    expect(custom.equiv_35mm_mm).toBe(100);
  });

  it("flags diffraction warning at very small aperture on MFT", () => {
    const mft = computeDofClient("mft", 25, 22, 3.0);
    expect(mft.diffraction_warning).toBe(true);
  });

  it("formats metric and imperial distances accurately", () => {
    expect(formatDistance(0.75, "metric")).toBe("75 cm");
    expect(formatDistance(3.5, "metric")).toBe("3.50 m");
    expect(formatDistance(1.0, "imperial")).toBe("3 ft 3 in");
    expect(formatDistance(null, "imperial")).toBe("∞");
    expect(DOF_QUICK_PRESETS.length).toBeGreaterThanOrEqual(5);
  });

  it("transliterates phonetic Tamil and Hindi words on space while preserving headings", () => {
    expect(transliterateLastWord("ARJUN\nmazhai ", "ta")).toBe("ARJUN\nமழை ");
    expect(transliterateLastWord("INT. ROOM - NIGHT ", "ta")).toBe("INT. ROOM - NIGHT ");
    expect(transliterateLastWord("barish ", "hi")).toBe("बारिश ");
    expect(transliterateLastWord("brishti ", "bn")).toBe("বৃষ্টি ");
    expect(transliterateLastWord("meenh ", "pa")).toBe("ਮੀਂਹ ");
  });
});
