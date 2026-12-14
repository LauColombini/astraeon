import type { Fill, Scene, SceneNode } from '@astraeon/render-engine';
import PDFDocument from 'pdfkit';

const PT_PER_MM = 72 / 25.4;

export interface PdfOptions {
  /** Incluye el sangrado y declara TrimBox/BleedBox. Predeterminado true. */
  readonly includeBleed?: boolean;
  /** Fecha de creación declarada en el PDF. Fijarla hace el archivo reproducible byte a byte. */
  readonly createdAt?: Date;
}

/**
 * PDF vectorial dibujado directamente desde la escena (sin pasar por SVG): una página al
 * tamaño final, con TrimBox y BleedBox, sin fuentes ni imágenes embebidas, color RGB.
 */
export function exportPdf(scene: Scene, options: PdfOptions = {}): Promise<Buffer> {
  const bleed = (options.includeBleed ?? true) ? scene.bleed : 0;
  const pageWidth = (scene.width + 2 * bleed) * PT_PER_MM;
  const pageHeight = (scene.height + 2 * bleed) * PT_PER_MM;
  const createdAt = options.createdAt ?? new Date(0);

  const doc = new PDFDocument({
    size: [pageWidth, pageHeight],
    margin: 0,
    pdfVersion: '1.7',
    compress: true,
    autoFirstPage: true,
    info: { Title: scene.title, Subject: scene.description, Author: 'Astraeon', Creator: 'Astraeon', Producer: 'Astraeon', CreationDate: createdAt, ModDate: createdAt },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => {
      resolve(Buffer.concat(chunks));
    });
    doc.on('error', reject);
  });

  const trim = [bleed * PT_PER_MM, bleed * PT_PER_MM, (bleed + scene.width) * PT_PER_MM, (bleed + scene.height) * PT_PER_MM];
  const boxes = doc.page.dictionary.data as Record<string, unknown>;
  boxes['TrimBox'] = trim;
  boxes['BleedBox'] = [0, 0, pageWidth, pageHeight];
  boxes['CropBox'] = [0, 0, pageWidth, pageHeight];

  // A partir de acá se dibuja en milímetros, con el origen en la esquina del área de corte.
  doc.scale(PT_PER_MM).translate(bleed, bleed);

  const gradients = new Map(scene.gradients.map((g) => [g.id, g]));
  const fillOf = (fill: Fill): string | PDFKit.PDFGradient => {
    if (typeof fill === 'string') return fill;
    const g = gradients.get(fill.gradient);
    if (g === undefined) throw new Error(`Gradiente inexistente: ${fill.gradient}`);
    const gradient = doc.radialGradient(g.cx, g.cy, 0, g.cx, g.cy, g.r);
    for (const stop of g.stops) gradient.stop(stop.offset, stop.color, stop.opacity);
    return gradient;
  };

  const draw = (node: SceneNode): void => {
    switch (node.type) {
      case 'rect':
        doc.rect(node.x, node.y, node.width, node.height).fill(fillOf(node.fill));
        return;
      case 'circle':
        if (node.fill !== undefined) {
          doc.circle(node.cx, node.cy, node.r).fillOpacity(node.fillOpacity ?? 1).fill(fillOf(node.fill));
        }
        if (node.stroke !== undefined) {
          doc.circle(node.cx, node.cy, node.r).lineWidth(node.strokeWidth ?? 0.1).strokeOpacity(node.strokeOpacity ?? 1).undash().stroke(node.stroke);
        }
        return;
      case 'path':
        if (node.fill !== undefined) {
          doc.path(node.d).fillOpacity(node.fillOpacity ?? 1).fill(fillOf(node.fill), node.fillRule === 'evenodd' ? 'even-odd' : 'non-zero');
        }
        if (node.stroke !== undefined) {
          doc.path(node.d).lineWidth(node.strokeWidth ?? 0.1).strokeOpacity(node.strokeOpacity ?? 1).lineCap(node.lineCap ?? 'butt').lineJoin(node.lineJoin ?? 'miter');
          if (node.dash !== undefined) doc.dash(node.dash[0] ?? 1, { space: node.dash[1] ?? node.dash[0] ?? 1 });
          else doc.undash();
          doc.stroke(node.stroke);
        }
        return;
      case 'group':
        doc.save();
        if (node.translate !== undefined) doc.translate(node.translate.x, node.translate.y);
        if (node.clipCircle !== undefined) doc.circle(node.clipCircle.cx, node.clipCircle.cy, node.clipCircle.r).clip();
        if (node.clipPath !== undefined) doc.path(node.clipPath.d).clip(node.clipPath.rule === 'evenodd' ? 'even-odd' : 'non-zero');
        node.children.forEach(draw);
        doc.restore();
    }
  };

  doc.rect(-scene.bleed, -scene.bleed, scene.width + 2 * scene.bleed, scene.height + 2 * scene.bleed).fill(scene.background);
  scene.nodes.forEach(draw);
  doc.end();
  return done;
}
