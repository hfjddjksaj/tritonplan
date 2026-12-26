import type { SkinId } from '../calendar';
import golden from './golden.json';
import { critterSig } from './golden-sig';
import { AVAILABLE, loadArt } from './index';

describe('the skin art registry', () => {
  it('has the finished skins', () => {
    expect([...AVAILABLE].sort()).toEqual([
      'april-fools', 'autumn', 'childrens-day', 'christmas', 'double-ninth', 'dragon-boat', 'fathers-day',
      'flower-festival', 'halloween', 'laba', 'lantern-festival', 'little-new-year', 'longtaitou', 'lunar-new-year',
      'mid-autumn', 'mothers-day', 'new-year', 'qixi', 'spring', 'summer', 'sun-god', 'teachers-day', 'thanksgiving',
      'torch-festival', 'winter',
    ]);
  });

  it('loads each skin under its own id', async () => {
    const stripH: Record<string, number> = golden.stripH;
    for (const id of AVAILABLE) expect((await loadArt(id))!.stripH).toBe(stripH[id]);
    // Several are equally tall, so the height alone would not notice two of them swapped.
    const critters: Record<string, string> = golden.critters;
    for (const id of AVAILABLE) expect(critterSig((await loadArt(id))!.critter)).toBe(critters[id]);
  }, 30_000); // compiles the art of every skin, on a machine that may be busy with the other suites

  it('answers null for a skin it has no art for', async () => {
    expect(await loadArt('leap-day' as SkinId)).toBeNull();
  });
});
