// Kaava kuvaksi ajatuskarttaa varten: LaTeX → SVG (MathJax, pelkkiä polkuja, ei fonttiriippuvuutta) → PNG-laatikko.
// Ladataan vasta, kun kaavaa tarvitaan.
import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import { loadImg } from './files';
import 'mathjax-full/js/input/tex/base/BaseConfiguration.js';
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js';
import 'mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js';
import 'mathjax-full/js/input/tex/boldsymbol/BoldsymbolConfiguration.js';
import 'mathjax-full/js/input/tex/mhchem/MhchemConfiguration.js';
import 'mathjax-full/js/input/tex/cancel/CancelConfiguration.js';
import 'mathjax-full/js/input/tex/color/ColorConfiguration.js';

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const doc = mathjax.document('', {
  InputJax: new TeX({ packages: ['base', 'ams', 'newcommand', 'boldsymbol', 'mhchem', 'cancel', 'color'] }),
  OutputJax: new SVG({ fontCache: 'none' }),
});

const EX = 8.6; // 1ex pikseleinä (fonttikoko ~19 px)
const INK = '#003249';
const PAD_X = 18, PAD_Y = 12, SCALE = 3;

/** MathJaxin yleisimmät virheet suomeksi. */
const fi = (m: string) =>
  /^Missing close brace/.test(m) ? 'sulkeva } puuttuu'
  : /^Extra close brace/.test(m) ? 'ylimääräinen }'
  : /^Undefined control sequence (.*)/.test(m) ? 'tuntematon komento ' + m.slice(27)
  : /^Missing argument for (.*)/.test(m) ? 'komennolta ' + m.slice(21) + ' puuttuu osa'
  : /Extra \\right|Missing \\right|Extra \\left/.test(m) ? '\\left ja \\right eivät ole pareittain'
  : /^Extra open brace|^Missing open brace/.test(m) ? 'aaltosulkeet eivät ole pareittain'
  : m;

/** Kaava SVG:nä ja sen koko pikseleinä. Virheellinen kaava → Error (suomeksi). */
export function texToSvg(latex: string): { svg: string; w: number; h: number } {
  const node = doc.convert(latex.trim(), { display: true });
  const out = adaptor.innerHTML(node);
  if (/data-mjx-error|data-mml-node="merror"/.test(out)) {
    const msg = (/data-mjx-error="([^"]*)"/.exec(out)?.[1] ?? '').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    throw new Error('Kaavassa on virhe' + (fi(msg) ? ': ' + fi(msg) : '.'));
  }
  const w = parseFloat(/width="([\d.]+)ex"/.exec(out)?.[1] ?? '4') * EX;
  const h = parseFloat(/height="([\d.]+)ex"/.exec(out)?.[1] ?? '2') * EX;
  const svg = out
    .replace(/width="[\d.]+ex"/, `width="${w}"`)
    .replace(/height="[\d.]+ex"/, `height="${h}"`)
    .replace(/currentColor/g, INK)
    // xmlns vain kerran: kaksi samaa attribuuttia on virheellinen SVG, jota Safari ja Firefox eivät suostu piirtämään
    .replace(/^<svg (?![^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg")/, '<svg xmlns="http://www.w3.org/2000/svg" ');
  return { svg, w, h };
}

/** SVG kuvaksi. Ei img.decode(): Chrome hylkää sillä SVG-kuvia joskus turhaan ("cannot be decoded"). */
async function loadSvg(svg: string): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    return await loadImg(url);
  } catch {
    try {
      return await loadImg('data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg))));
    } catch {
      throw new Error('Kaavaa ei saatu kuvaksi. Kokeile uudelleen.');
    }
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Kaava valkoisessa pyöreäkulmaisessa laatikossa PNG-kuvana (terävä myös lähennettäessä). */
export async function texToPng(latex: string): Promise<{ dataURL: string; w: number; h: number }> {
  const { svg, w, h } = texToSvg(latex);
  const bw = Math.ceil(w + PAD_X * 2), bh = Math.ceil(Math.max(h, 22) + PAD_Y * 2);
  const img = await loadSvg(svg);
  const c = document.createElement('canvas');
  c.width = bw * SCALE;
  c.height = bh * SCALE;
  const g = c.getContext('2d')!;
  g.scale(SCALE, SCALE);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#b9c6cf';
  g.lineWidth = 1.5;
  g.beginPath();
  g.roundRect(0.75, 0.75, bw - 1.5, bh - 1.5, 12);
  g.fill();
  g.stroke();
  g.drawImage(img, (bw - w) / 2, (bh - h) / 2, w, h);
  return { dataURL: c.toDataURL('image/png'), w: bw, h: bh };
}
