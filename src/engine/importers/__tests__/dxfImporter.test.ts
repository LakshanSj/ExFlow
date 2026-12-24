import { describe, it, expect } from 'vitest';
import { parseAsciiDxf } from '../dxfImporter';

const SAMPLE_DXF = `0
SECTION
2
ENTITIES
0
LINE
8
WALLS
10
0
20
0
11
20
20
0
0
LWPOLYLINE
8
BOOTHS
70
1
10
2
20
2
10
8
20
2
10
8
20
6
10
2
20
6
0
ENDSEC
0
EOF`;

describe('parseAsciiDxf', () => {
  it('parses LINE and closed LWPOLYLINE entities and normalizes to metric bounds', () => {
    const res = parseAsciiDxf(SAMPLE_DXF, 40);
    expect(res.features.length).toBe(2);
    expect(res.features[0].featureType).toBe('wall');
    expect(res.features[1].featureType).toBe('booth');
    expect(res.features[1].points.length).toBe(4);
    expect(res.widthMeters).toBe(40);
    expect(res.heightMeters).toBe(12);
  });

  it('returns empty features gracefully when no entities are present', () => {
    const res = parseAsciiDxf('0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF');
    expect(res.features).toEqual([]);
  });
});
