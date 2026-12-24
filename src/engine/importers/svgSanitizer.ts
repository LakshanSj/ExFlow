/**
 * Safe SVG Sanitizer for User-Uploaded Floor Plans.
 * Strips executable elements (<script>, <foreignObject>, <iframe>, <object>, <embed>),
 * inline event handlers (on*), and javascript:/data:text/html URIs before rendering
 * or uploading an SVG floor plan.
 */

const BLOCKED_TAGS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'applet',
  'meta',
  'link',
]);

const URL_ATTRS = new Set(['href', 'xlink:href', 'src', 'action', 'formaction']);

export interface SanitizedSvgResult {
  svgText: string;
  viewBoxWidth: number;
  viewBoxHeight: number;
  dataUrl: string;
}

function parseLength(value: string | null): number | null {
  if (!value) return null;
  const num = parseFloat(value.replace(/[a-z%]+$/i, ''));
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function sanitizeSvgContent(rawSvg: string): SanitizedSvgResult {
  const trimmed = rawSvg.trim();
  if (!trimmed.toLowerCase().includes('<svg')) {
    throw new Error('File does not contain a valid <svg> root element.');
  }

  // Fallback regex-safe DOM sanitization using DOMParser when in browser/jsdom,
  // or deterministic regex strip in pure Node environments.
  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, 'image/svg+xml');
    const parseError = doc.querySelector('parsererror');
    if (parseError) {
      throw new Error('Invalid SVG markup: unable to parse XML.');
    }

    const svgEl = doc.documentElement;
    if (!svgEl || svgEl.tagName.toLowerCase() !== 'svg') {
      throw new Error('Root element must be <svg>.');
    }

    const walk = (el: Element) => {
      const children = Array.from(el.children);
      for (const child of children) {
        if (BLOCKED_TAGS.has(child.tagName.toLowerCase())) {
          child.remove();
          continue;
        }
        walk(child);
      }

      for (const attr of Array.from(el.attributes)) {
        const nameLower = attr.name.toLowerCase();
        const valTrimmed = attr.value.trim().toLowerCase();
        if (nameLower.startsWith('on')) {
          el.removeAttribute(attr.name);
        } else if (
          URL_ATTRS.has(nameLower) &&
          (valTrimmed.startsWith('javascript:') ||
            valTrimmed.startsWith('data:text/html') ||
            valTrimmed.startsWith('vbscript:'))
        ) {
          el.removeAttribute(attr.name);
        }
      }
    };

    walk(svgEl);

    if (!svgEl.getAttribute('xmlns')) {
      svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }

    const vb = svgEl.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
    const viewBoxWidth =
      (vb && vb.length === 4 && Number.isFinite(vb[2]) && vb[2] > 0 ? vb[2] : null) ??
      parseLength(svgEl.getAttribute('width')) ??
      1000;
    const viewBoxHeight =
      (vb && vb.length === 4 && Number.isFinite(vb[3]) && vb[3] > 0 ? vb[3] : null) ??
      parseLength(svgEl.getAttribute('height')) ??
      700;

    const serializer = new XMLSerializer();
    const svgText = serializer.serializeToString(svgEl);
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;

    return { svgText, viewBoxWidth, viewBoxHeight, dataUrl };
  }

  // Pure Node fallback (used if DOMParser is unavailable)
  const stripped = trimmed
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:href|xlink:href|src)\s*=\s*("|')\s*(?:javascript:|data:text\/html)[^"']*\1/gi, '');

  const vbMatch = stripped.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  const vbParts = vbMatch ? vbMatch[1].trim().split(/[\s,]+/).map(Number) : [];
  const viewBoxWidth =
    vbParts.length === 4 && Number.isFinite(vbParts[2]) && vbParts[2] > 0 ? vbParts[2] : 1000;
  const viewBoxHeight =
    vbParts.length === 4 && Number.isFinite(vbParts[3]) && vbParts[3] > 0 ? vbParts[3] : 700;

  return {
    svgText: stripped,
    viewBoxWidth,
    viewBoxHeight,
    dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(stripped)}`,
  };
}
