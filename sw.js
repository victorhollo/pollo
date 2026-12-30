// Pöllön service worker: sovellus aukeaa ja toimii ilman verkkoa.
// vite.config.ts täyttää listat ja version julkaisuversiota tehdessä (dist/sw.js).
// Tiedot (muistiinpanot, kortit) ovat selaimen muistissa eivätkä kulje tämän kautta.
const VERSION = "e2e014af98a9";
const SHELL = ["./","favicon.svg","manifest.webmanifest","apple-touch-icon.png","assets/index-CAVxLu-L.js","assets/rolldown-runtime-DUjHZjTj.js","assets/perus-BAq4QDHE.js","assets/index-DNu8bQkn.css","assets/archivo-DY7AcnAa.woff2","assets/instrument-serif-italic-DKMiL14s.woff2"]; // tarvitaan heti: sivu, pääskripti, tyylit, fontit
const WARM = ["assets/Assistant-Bold-gm-uSS1B.woff2","assets/Assistant-Medium-DrcxCXg3.woff2","assets/Assistant-Regular-DVxZuzxb.woff2","assets/Assistant-SemiBold-SCI4bEL9.woff2","assets/Editor-B9GPRDxa.js","assets/KaTeX_AMS-Regular-BQhdFMY1.woff2","assets/KaTeX_Caligraphic-Bold-Dq_IR9rO.woff2","assets/KaTeX_Caligraphic-Regular-Di6jR-x-.woff2","assets/KaTeX_Fraktur-Bold-CL6g_b3V.woff2","assets/KaTeX_Fraktur-Regular-CTYiF6lA.woff2","assets/KaTeX_Main-Bold-Cx986IdX.woff2","assets/KaTeX_Main-BoldItalic-DxDJ3AOS.woff2","assets/KaTeX_Main-Italic-NWA7e6Wa.woff2","assets/KaTeX_Main-Regular-B22Nviop.woff2","assets/KaTeX_Math-BoldItalic-CZnvNsCZ.woff2","assets/KaTeX_Math-Italic-t53AETM-.woff2","assets/KaTeX_SansSerif-Bold-D1sUS0GD.woff2","assets/KaTeX_SansSerif-Italic-C3H0VqGB.woff2","assets/KaTeX_SansSerif-Regular-DDBCnlJ7.woff2","assets/KaTeX_Script-Regular-D3wIWfF6.woff2","assets/KaTeX_Size1-Regular-mCD8mA8B.woff2","assets/KaTeX_Size2-Regular-Dy4dx90m.woff2","assets/KaTeX_Size4-Regular-Dl5lxZxV.woff2","assets/KaTeX_Typewriter-Regular-CO6r4hn1.woff2","assets/Kartta-D_O2bRP1.css","assets/Kartta-NLCecIo2.js","assets/OwlScene-DUjuqT1E.js","assets/aakkoset-Bu2AkuR9.js","assets/abnfDiagram-VCTEODGH-D3IgaDY3.js","assets/ar-SA-G6X2FPQ2-B4wlvRWf.js","assets/architecture-7GRP2DOG-Bj-BG8FR.js","assets/architectureDiagram-5GKGNRK7-CKsxV6CC.js","assets/az-AZ-76LH7QW2-COKzVbt4.js","assets/bg-BG-XCXSNQG7-B7FpUB9U.js","assets/blockDiagram-I7D4REHJ-ZU-Ma_DC.js","assets/bn-BD-2XOGV67Q-B8wlAkDw.js","assets/c4Diagram-7LVT6UL2-CnqjIpn8.js","assets/ca-ES-6MX7JW3Y-CvHFijsO.js","assets/channel-7H17nXa2.js","assets/chunk-2Q5K7J3B-C1jixKkw.js","assets/chunk-4HAMMTFA-Cbr3-J8D.js","assets/chunk-5VM5RSS4-ZNzvKenW.js","assets/chunk-75Z2AOVW-jDyRPexd.js","assets/chunk-DU6HZSFF-YQlnx1Ey.js","assets/chunk-EIO257PC-BMjZUUwu.js","assets/chunk-F27PBJKO-CAXGr_M9.js","assets/chunk-FOHPRMQF-Dc_Oea76.js","assets/chunk-GMAD6QVW-ZZUwd_Er.js","assets/chunk-GVQU2GXP-CUGc8tRx.js","assets/chunk-IMKFNOWR-BSGvwrwo.js","assets/chunk-JWPE2WC7-DVXcaiue.js","assets/chunk-L3NEJ4N5-DpedRP-P.js","assets/chunk-OSK3NFVY-D0ui-bEI.js","assets/chunk-P2QGCYS3-ewj9WTzM.js","assets/chunk-POPQ4Y6H-Bq-aQIix.js","assets/chunk-PWAF6VOD-CoOFgJi2.js","assets/chunk-SHT3W25Y-DmgrxFnG.js","assets/chunk-SVP7TREG-BoneY5hv.js","assets/chunk-TICWLB2K-CR6CJaBy.js","assets/chunk-XXDRQBXY-CTZmQi8Y.js","assets/chunk-Y2CYZVJY-DsF7k-Jl.js","assets/classDiagram-ZZMXUADV-BZoRD4ET.js","assets/classDiagram-v2-VYDZK3BY-BZoRD4ET.js","assets/cose-bilkent-JH36ORCC-C0QvSm1T.js","assets/cs-CZ-2BRQDIVT-AMltBNxs.js","assets/cynefin-OW5HDTMX-BcDuuuQ3.js","assets/cynefinDiagram-5FMLGOSQ-B8kdbhEQ.js","assets/cytoscape.esm-nGYc383L.js","assets/d3-scale-okpWUcMn.js","assets/d3-selection-Cegu-F3-.js","assets/da-DK-5WZEPLOC-BTZ2ot30.js","assets/dagre-3hVvpGrd.js","assets/dagre-GXQ25YYZ-Dc8OmdIA.js","assets/de-DE-XR44H4JA-Ducwy2ee.js","assets/diagram-S7CK7UJ4-DcTuL3_n.js","assets/diagram-UQ7AKVKN-DPYPBTYg.js","assets/diagram-VSXAHHWV-4nmLM1wr.js","assets/diagram-VX7I27RA-d6ZU1hsG.js","assets/diagram-Z3DM3KII-ThrBMDXx.js","assets/directory-open-01563666-D4xXyWb_.js","assets/directory-open-4ed118d0-1i309Asm.js","assets/dist-BHwTnZIG.js","assets/dist-JiDYIZDn.js","assets/ebnfDiagram-PWID7BFC-B2nA_-Tp.js","assets/el-GR-BZB4AONW-FoGiy_aS.js","assets/en-B4ZKOASM-BU2B4sqc.js","assets/engine-B2oF0Qd8.js","assets/erDiagram-RLTQ6QDP-9W4ELRHt.js","assets/es-ES-U4NZUMDT-x4ypV2zg.js","assets/eu-ES-A7QVB2H4-CJ_LMKcp.js","assets/eventmodeling-NTZA5JFV-D0Lo6Ntc.js","assets/fa-IR-HGAKTJCU-DbIL6Is1.js","assets/fi-FI-Z5N7JZ37-B2jX1d11.js","assets/file-open-002ab408-BHUWm0Sh.js","assets/file-open-7c801643-DZtJT5zp.js","assets/file-save-3189631c-CO9S4HFW.js","assets/file-save-745eba88-Bwdfz6OZ.js","assets/flowDiagram-HODETNUW-D3EBmYJA.js","assets/fr-FR-RHASNOE6-AcIImfna.js","assets/ganttDiagram-EL5Y4UJY-C65PyFSk.js","assets/gitGraph-4MIJSDKK-BULMnjgA.js","assets/gitGraphDiagram-WWUBYQGX-Cholx2Hy.js","assets/gl-ES-HMX3MZ6V-DENu4Rc2.js","assets/graphlib-7nQ5Ng6P.js","assets/he-IL-6SHJWFNN-CfRGUxEK.js","assets/hi-IN-IWLTKZ5I-CJA2rlLt.js","assets/hu-HU-A5ZG7DT2-B9Z6fcmK.js","assets/id-ID-SAP4L64H-CQBW6f1i.js","assets/image-GAAHSSAO-D_ccaFC0.js","assets/image-blob-reduce.esm-BboplRlq.js","assets/info-A6RAGUB7-DaGM-udf.js","assets/infoDiagram-27XIBGKW-C2w3DSz3.js","assets/ishikawaDiagram-5VMMS53U-DilPhCC_.js","assets/it-IT-JPQ66NNP-cdEzvJLq.js","assets/ja-JP-DBVTYXUO-Bc1tsSf3.js","assets/journeyDiagram-3NMN7TZE-BMCFyYPC.js","assets/kaa-6HZHGXH3-CTMYpuFR.js","assets/kab-KAB-ZGHBKWFO-C1a2nruK.js","assets/kanban-definition-UXKFOSKX-DRBVBgSh.js","assets/kansiot-CVthBKoY.js","assets/karttaKuva-B5Dr9sJA.js","assets/katex-DFBh95Kb.css","assets/katex-Dr7zZmvi.js","assets/kirjat-D4G7yMJq.js","assets/kk-KZ-P5N5QNE5-DDqun_Pn.js","assets/km-KH-HSX4SM5Z-38VHGSJR.js","assets/ko-KR-MTYHY66A-gQ58QJQl.js","assets/ku-TR-6OUDTVRD-C3f57Cl2.js","assets/lennokki-CWX9Wc44.js","assets/lopsSisallot-BFo_wADE.js","assets/lt-LT-XHIRWOB4-CdjhYgx_.js","assets/lv-LV-5QDEKY6T-BiQl-d1Q.js","assets/mathfield-ySmmuSmH.js","assets/mathjax-CPiT8PEo.js","assets/mathlive-BK-2_aYQ.js","assets/medal-DCFML7ug.js","assets/mermaid-parser.core-dphhixl8.js","assets/mindmap-DoUsNb4u.js","assets/mindmap-definition-YA3MSWOX-B5l6WtFn.js","assets/morph-CI2hq_wq.js","assets/mr-IN-CRQNXWMA-DqRlRBxL.js","assets/my-MM-5M5IBNSE-x5v8eWn3.js","assets/nb-NO-T6EIAALU-DrMphEwj.js","assets/nl-NL-IS3SIHDZ-BKuLTTM-.js","assets/nn-NO-6E72VCQL-SZiuSvXb.js","assets/oc-FR-POXYY2M6-BiByoun4.js","assets/outline-l9fOfK_H.js","assets/owlModel-DEHJGvsP.js","assets/pa-IN-N4M65BXN-B5_JRuzA.js","assets/packet-AYTQ26CC-Bdw64DVO.js","assets/paja-CjQ33kJB.js","assets/palat-sQozOj09.js","assets/pdf-DipdKTYB.js","assets/pdf.worker.min-CIqJB0yW.mjs","assets/pegDiagram-XKGWAZYB-BOt60dgx.js","assets/percentages-BXMCSKIN-h8ohaz2a.js","assets/pica-JlkVCb_R.js","assets/pie-WAS4IAKB-Bbq_jZFI.js","assets/pieDiagram-E7YTZNPT-BePAfEl9.js","assets/pl-PL-T2D74RX3-tivm23C7.js","assets/prod-DlQ6A-1C.js","assets/pt-BR-5N22H2LF-4Sf7zq4p.js","assets/pt-PT-UZXXM6DQ-DBVCxKMZ.js","assets/quadrantDiagram-AXDQQJYC-KuBH3MT8.js","assets/radar-RG4KPBEZ-BMRhriWK.js","assets/railroad-74A4TZTK-CJ2bfxPU.js","assets/railroad-abnf-HS5TGJTU-C2RO_pnV.js","assets/railroad-ebnf-LZEXJU2U-fP1mxxKm.js","assets/railroad-peg-WCYAUIDC-uNeQyBLu.js","assets/railroadDiagram-O6MQD6OU-L6G57grg.js","assets/requirementDiagram-BXWQKSXE-BJAUcrq8.js","assets/ro-RO-JPDTUUEW-Cq2R7TYR.js","assets/rough.esm-DHFBfceb.js","assets/roundRect-D01gJrlt.js","assets/ru-RU-B4JR7IUQ-DbgwrPMP.js","assets/sankeyDiagram-P5KCCOFB-C-0GrHnO.js","assets/sequenceDiagram-WJ2MYXX4-DVhsAASM.js","assets/si-LK-N5RQ5JYF-DPH6thMe.js","assets/sizeCapture-INFHLROL-3uHXrFqA.js","assets/sk-SK-C5VTKIMK-DBZe3d1J.js","assets/sl-SI-NN7IZMDC-DjTK9NZ4.js","assets/src-CohbRWDK.js","assets/stage-DvaUeevO.js","assets/stamp-gLoCC_7_.js","assets/stateDiagram-D77RDMKH-C_hwrJ7o.js","assets/stateDiagram-v2-MP3YSRHH-vXO6A3Rg.js","assets/subset-shared.chunk-Iv3c-XR1.js","assets/subset-worker.chunk-EycjUrq3.js","assets/sv-SE-XGPEYMSR-Dlw8w85A.js","assets/swimlanes-42K2YHIH-C9aSKOJ-.js","assets/swimlanesDiagram-VR7AAH4N-C8JZveTN.js","assets/ta-IN-2NMHFXQM-C4mEPNRK.js","assets/texsvg-DLwW3W-9.js","assets/th-TH-HPSO5L25-lSOa0KUI.js","assets/timeline-definition-24CTP7MA-BoeS3rJP.js","assets/tiptap~Editor-BdJ50J4k.js","assets/tiptap~Editor~Kartta~mindmap~karttaKuva-0DJKsoo5.js","assets/tiptap~Editor~katex-xete5n8n.js","assets/tr-TR-DEFEU3FU-CJw4Clmf.js","assets/treeView-Q6P3EWNA-BGif2F3N.js","assets/treemap-WGGIJYW6-DV0BdUqD.js","assets/uk-UA-QMV73CPH-BqlDGrW5.js","assets/vennDiagram-4TSXK5OY-e0sZ1wvg.js","assets/vi-VN-M7AON7JQ-x7pZN5xP.js","assets/wardley-WFR3VGLG-BVjWnwas.js","assets/wardleyDiagram-VM6X3IG4-CDEX-rbf.js","assets/xychartDiagram-S5SC5T6Z-isNgzqi2.js","assets/zh-CN-LNUGB5OW-CrusJS5t.js","assets/zh-HK-E62DVLB3-CMZKdm6D.js","assets/zh-TW-RAJ6MFWO-Cex0ilex.js","excalidraw-assets/fonts/Assistant/Assistant-Bold.woff2","excalidraw-assets/fonts/Assistant/Assistant-Medium.woff2","excalidraw-assets/fonts/Assistant/Assistant-Regular.woff2","excalidraw-assets/fonts/Assistant/Assistant-SemiBold.woff2","excalidraw-assets/fonts/Cascadia/CascadiaCode-Regular.woff2","excalidraw-assets/fonts/ComicShanns/ComicShanns-Regular-279a7b317d12eb88de06167bd672b4b4.woff2","excalidraw-assets/fonts/ComicShanns/ComicShanns-Regular-6e066e8de2ac57ea9283adb9c24d7f0c.woff2","excalidraw-assets/fonts/ComicShanns/ComicShanns-Regular-dc6a8806fa96795d7b3be5026f989a17.woff2","excalidraw-assets/fonts/ComicShanns/ComicShanns-Regular-fcb0fc02dcbee4c9846b3e2508668039.woff2","excalidraw-assets/fonts/Excalifont/Excalifont-Regular-349fac6ca4700ffec595a7150a0d1e1d.woff2","excalidraw-assets/fonts/Excalifont/Excalifont-Regular-3f2c5db56cc93c5a6873b1361d730c16.woff2","excalidraw-assets/fonts/Excalifont/Excalifont-Regular-41b173a47b57366892116a575a43e2b6.woff2","excalidraw-assets/fonts/Excalifont/Excalifont-Regular-623ccf21b21ef6b3a0d87738f77eb071.woff2","excalidraw-assets/fonts/Excalifont/Excalifont-Regular-a88b72a24fb54c9f94e3b5fdaa7481c9.woff2","excalidraw-assets/fonts/Excalifont/Excalifont-Regular-b9dcf9d2e50a1eaf42fc664b50a3fd0d.woff2","excalidraw-assets/fonts/Excalifont/Excalifont-Regular-be310b9bcd4f1a43f571c46df7809174.woff2","excalidraw-assets/fonts/Liberation/LiberationSans-Regular.woff2","excalidraw-assets/fonts/Lilita/Lilita-Regular-i7dPIFZ9Zz-WBtRtedDbYE98RXi4EwSsbg.woff2","excalidraw-assets/fonts/Lilita/Lilita-Regular-i7dPIFZ9Zz-WBtRtedDbYEF8RXi4EwQ.woff2","excalidraw-assets/fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTA3j6zbXWjgevT5.woff2","excalidraw-assets/fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTQ3j6zbXWjgeg.woff2","excalidraw-assets/fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTk3j6zbXWjgevT5.woff2","excalidraw-assets/fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTo3j6zbXWjgevT5.woff2","excalidraw-assets/fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTs3j6zbXWjgevT5.woff2","excalidraw-assets/fonts/Virgil/Virgil-Regular.woff2","icon-192.png","icon-512.png","icon-maskable-512.png"]; // loput (editori, kartta, PDF…) haetaan taustalla
const CACHE = 'pollo-' + VERSION;
const META = 'pollo-meta';
const BASE = new URL('./', self.location).href;
const abs = (u) => new URL(u, BASE).href;
const hashed = (u) => u.startsWith('assets/'); // nimessä sisällön tiiviste: sama nimi = sama sisältö

/** Hakee tiedostot välimuistiin. Tiivisteelliset otetaan edellisestä versiosta, jos ne ovat jo siellä. */
async function fill(list, strict) {
  const c = await caches.open(CACHE);
  const have = new Set((await c.keys()).map((r) => r.url));
  const todo = list.filter((u) => !have.has(abs(u)));
  const one = async (u) => {
    const url = abs(u);
    const old = hashed(u) && (await caches.match(url));
    const res = old || (await fetch(url, { cache: 'no-cache' }));
    if (!res.ok) throw new Error(u + ' ' + res.status);
    await c.put(url, res);
  };
  if (strict) return Promise.all(todo.map(one));
  // taustalla neljä kerrallaan; epäonnistuneet yritetään seuraavalla avauksella
  for (let i = 0; i < todo.length; i += 4) await Promise.allSettled(todo.slice(i, i + 4).map(one));
}

self.addEventListener('install', (e) => e.waitUntil(fill(SHELL, true)));

self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      // edellinen versio jää talteen, jotta jo auki olevat välilehdet saavat vielä vanhat tiedostonsa
      const meta = await caches.open(META);
      const prev = await (await meta.match('current'))?.text();
      if (prev !== CACHE) await meta.put('current', new Response(CACHE));
      const keepName = new Set([CACHE, META, prev !== CACHE ? prev : undefined]);
      for (const n of await caches.keys()) if (n.startsWith('pollo-') && !keepName.has(n)) await caches.delete(n);
      await self.clients.claim();
    })(),
  ),
);

self.addEventListener('message', (e) => {
  const t = e.data && e.data.type;
  if (t === 'skip') self.skipWaiting();
  else if (t === 'warm') e.waitUntil(fill(WARM, false));
  else if (t === 'status')
    e.waitUntil(
      (async () => {
        const c = await caches.open(CACHE);
        const have = new Set((await c.keys()).map((r) => r.url));
        const all = [...SHELL, ...WARM];
        e.ports[0]?.postMessage({ version: VERSION, ready: all.filter((u) => have.has(abs(u))).length, total: all.length });
      })(),
    );
});

async function page(req) {
  const hit = await (await caches.open(CACHE)).match(BASE);
  if (hit) return hit;
  try {
    return await fetch(req);
  } catch (err) {
    return (await caches.match(BASE)) || Promise.reject(err);
  }
}

async function file(req) {
  const c = await caches.open(CACHE);
  const hit = (await c.match(req)) || (await caches.match(req));
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') await c.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(BASE) || req.headers.has('range')) return;
  const rel = new URL(req.url).pathname.slice(new URL(BASE).pathname.length);
  if (rel === 'sw.js') return;
  if (req.mode === 'navigate') {
    if (rel === '' || rel === 'index.html') e.respondWith(page(req));
    return; // muut sivut suoraan verkosta
  }
  e.respondWith(file(req));
});
