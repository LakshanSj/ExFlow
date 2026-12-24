import { describe, it, expect } from 'vitest';
import { classifyPositionUncertainty } from '../types';

describe('classifyPositionUncertainty', () => {
  it('marks QR checkpoints as high confidence without warning', () => {
    const res = classifyPositionUncertainty(null, 'qr_checkpoint');
    expect(res.confidence).toBe('high');
    expect(res.showWarning).toBe(false);
  });

  it('warns when browser GPS accuracy is poor (> 20m)', () => {
    const res = classifyPositionUncertainty(45, 'gps');
    expect(res.confidence).toBe('low');
    expect(res.showWarning).toBe(true);
    expect(res.message).toContain('±45m');
  });

  it('reports high confidence for accurate GPS (<= 8m)', () => {
    const res = classifyPositionUncertainty(5, 'gps');
    expect(res.confidence).toBe('high');
    expect(res.showWarning).toBe(false);
  });
});
