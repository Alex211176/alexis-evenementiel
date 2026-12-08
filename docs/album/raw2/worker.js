/* Décodage des négatifs (CR3, CR2, NEF…) hors du fil principal.
   Sortie : RVB linéaire 16 bits, espace sRGB, balance des blancs de l'appareil. */
import { LibRaw } from "./libraw-bundle.js";

let ready = null;
onmessage = async ({ data }) => {
  try {
    ready = ready || LibRaw.initialize();
    await ready;
    const d = new LibRaw();
    await d.waitUntilReady();
    d.open(data.buf);
    d.unpack();
    d.setUseCameraWb(1);
    d.setOutputColor(1);
    d.setOutputBps(16);
    d.setGamma(1, 1);
    d.setNoAutoBright(1);
    d.setHighlight(2);              // mélange : garde de la matière dans les hautes lumières
    d.setHalfSize(data.half ? 1 : 0);
    d.dcrawProcess();
    const im = d.dcrawMakeMemImage();
    const b = im.data;
    const out = new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    try { d.dispose(); } catch (e) {}
    postMessage({ w: im.width, h: im.height, data: out }, [out.buffer]);
  } catch (e) {
    postMessage({ error: String((e && e.message) || e) });
  }
};
