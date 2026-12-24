import { describe, it, expect } from 'vitest';
import { sanitizeSvgContent } from '../svgSanitizer';

describe('sanitizeSvgContent', () => {
  it('strips <script> tags, inline event handlers, and javascript: hrefs', () => {
    const dirty = `
      <svg viewBox="0 0 800 600" onload="alert(1)">
        <script>alert('xss')</script>
        <foreignObject width="100" height="100"><div>evil</div></foreignObject>
        <a href="javascript:alert(2)"><rect x="10" y="10" width="50" height="50" onclick="steal()" /></a>
        <rect x="100" y="100" width="200" height="120" fill="#fff" stroke="#111" />
      </svg>
    `;

    const res = sanitizeSvgContent(dirty);
    expect(res.svgText).not.toContain('<script');
    expect(res.svgText).not.toContain('foreignObject');
    expect(res.svgText).not.toContain('onload=');
    expect(res.svgText).not.toContain('onclick=');
    expect(res.svgText).not.toContain('javascript:');
    expect(res.svgText).toContain('stroke="#111"');
    expect(res.viewBoxWidth).toBe(800);
    expect(res.viewBoxHeight).toBe(600);
    expect(res.dataUrl.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
  });

  it('throws on non-SVG input', () => {
    expect(() => sanitizeSvgContent('<div>not svg</div>')).toThrow();
  });
});
