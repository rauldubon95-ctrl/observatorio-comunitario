// Dónde se dibuja una ficha: en una imagen o en un PDF. Todo ocurre en el navegador de quien la descarga; nada se envía a ningún servidor.
import { PAIS, SITIO } from '../sitio.ts'
export type Pinta = { relleno?: string; trazo?: string; grosor?: number }
export interface Lienzo {
  medir: (t: string, tam: number, negrita?: boolean) => number
  texto: (t: string, x: number, y: number, tam: number, color: string, negrita?: boolean, halo?: number) => void
  rect: (x: number, y: number, ancho: number, alto: number, p: Pinta) => void
  circulo: (x: number, y: number, r: number, p: Pinta) => void
  /** Un trazo de SVG con órdenes M, L y Z, movido a (x, y) y multiplicado por k. */
  ruta: (d: string, x: number, y: number, k: number, p: Pinta) => void
  /** Pega una imagen ya dibujada. */
  imagen: (c: HTMLCanvasElement, x: number, y: number, ancho: number, alto: number) => void
  /** Lo que se dibuje dentro no se sale de ese cuadro. */
  recorte: (x: number, y: number, ancho: number, alto: number, dibujar: () => void) => void
  pagina: () => void
}

export const LETRA = '"Atkinson Hyperlegible Next Variable", system-ui, sans-serif'
const letra = (tam: number, negrita?: boolean) => `${negrita ? 700 : 400} ${tam}px ${LETRA}`
/** Sin esto, la primera imagen podría salir con otra letra. */
export const cargarLetra = () => Promise.all([document.fonts.load(letra(20)), document.fonts.load(letra(20, true))])

/** Imagen de una sola hoja. Lo que cae en una segunda hoja no se dibuja. */
export class LienzoImagen implements Lienzo {
  readonly canvas = document.createElement('canvas')
  private readonly c: CanvasRenderingContext2D
  private hoja = 1
  constructor(ancho: number, alto: number, escala = 1.6) {
    this.canvas.width = Math.round(ancho * escala); this.canvas.height = Math.round(alto * escala)
    this.c = this.canvas.getContext('2d')!
    this.c.scale(escala, escala)
    this.c.fillStyle = '#fff'; this.c.fillRect(0, 0, ancho, alto)
    this.c.lineJoin = 'round'
  }
  medir(t: string, tam: number, negrita?: boolean) { this.c.font = letra(tam, negrita); return this.c.measureText(t).width }
  private pintar(p: Pinta, r?: Path2D) {
    if (this.hoja > 1) return
    if (p.relleno) { this.c.fillStyle = p.relleno; if (r) this.c.fill(r); else this.c.fill() }
    if (p.trazo) { this.c.strokeStyle = p.trazo; this.c.lineWidth = p.grosor ?? 1; if (r) this.c.stroke(r); else this.c.stroke() }
  }
  texto(t: string, x: number, y: number, tam: number, color: string, negrita?: boolean, halo?: number) {
    if (this.hoja > 1) return
    this.c.font = letra(tam, negrita)
    if (halo) { this.c.strokeStyle = '#fff'; this.c.lineWidth = halo; this.c.strokeText(t, x, y) }
    this.c.fillStyle = color; this.c.fillText(t, x, y)
  }
  rect(x: number, y: number, ancho: number, alto: number, p: Pinta) { this.c.beginPath(); this.c.rect(x, y, ancho, alto); this.pintar(p) }
  circulo(x: number, y: number, r: number, p: Pinta) { this.c.beginPath(); this.c.arc(x, y, r, 0, 2 * Math.PI); this.pintar(p) }
  ruta(d: string, x: number, y: number, k: number, p: Pinta) {
    this.c.save(); this.c.translate(x, y); this.c.scale(k, k)
    this.pintar({ ...p, grosor: (p.grosor ?? 1) / k }, new Path2D(d))
    this.c.restore()
  }
  imagen(c: HTMLCanvasElement, x: number, y: number, ancho: number, alto: number) { if (this.hoja === 1) this.c.drawImage(c, x, y, ancho, alto) }
  recorte(x: number, y: number, ancho: number, alto: number, dibujar: () => void) { this.c.save(); this.c.beginPath(); this.c.rect(x, y, ancho, alto); this.c.clip(); dibujar(); this.c.restore() }
  pagina() { this.hoja++ }
  async archivo(tipo: 'image/png' | 'image/jpeg'): Promise<Blob> {
    return new Promise((si, no) => this.canvas.toBlob((b) => (b ? si(b) : no(new Error('No se pudo crear la imagen.'))), tipo, 0.92))
  }
}

// Anchos de Helvetica y Helvetica negrita, las letras que todo lector de PDF ya tiene. Caracteres 32 a 126 y 128 a 255 de WinAnsi.
const ANCHOS = [
  `278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 556 350 222 556 333 1000 556 556 333 1000 667 333 1000 350 611 350 350 222 222 333 333 350 556 1000 333 1000 500 333 944 350 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500 556 500`,
  `278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 556 350 278 556 500 1000 556 556 333 1000 667 333 1000 350 611 350 350 278 278 500 500 350 556 1000 333 1000 556 333 944 350 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556 611 556`,
].map((t) => { const n = t.split(' ').map(Number); return (c: number) => (c < 128 ? n[c - 32] : n[c - 33]) ?? 500 })
const ESPECIALES = new Map(Object.entries({ '€': 128, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151 }))
/** Los códigos WinAnsi de un texto. Lo que esa letra no tiene se cambia por «?». */
export const codigos = (t: string) => [...t.normalize('NFC')].map((l) => { const c = ESPECIALES.get(l) ?? l.codePointAt(0)!; return (c >= 32 && c < 127) || (c > 127 && c < 256) ? c : 63 })
const n2 = (n: number) => String(Math.round(n * 100) / 100)
const rgb = (h: string) => { const c = h.length === 4 ? [...h.slice(1)].map((x) => x + x) : [h.slice(1, 3), h.slice(3, 5), h.slice(5, 7)]; return c.map((x) => n2(parseInt(x, 16) / 255)).join(' ') }

/** PDF con texto de verdad: se puede buscar, copiar y leer con un lector de pantalla. */
export class LienzoPdf implements Lienzo {
  private hojas: string[][] = [[]]
  private imagenes: HTMLCanvasElement[] = []
  constructor(private readonly ancho: number, private readonly alto: number, private readonly titulo: string) {}
  private get o() { return this.hojas.at(-1)! }
  medir(t: string, tam: number, negrita?: boolean) { return codigos(t).reduce((n, c) => n + ANCHOS[negrita ? 1 : 0]!(c), 0) * tam / 1000 }
  texto(t: string, x: number, y: number, tam: number, color: string, negrita?: boolean, halo?: number) {
    const hex = codigos(t).map((c) => c.toString(16).padStart(2, '0')).join(''), letra = `/F${negrita ? 2 : 1} ${n2(tam)} Tf 1 0 0 -1 ${n2(x)} ${n2(y)} Tm`
    if (halo) this.o.push(`BT ${letra} 1 Tr 1 1 1 RG ${n2(halo)} w <${hex}> Tj ET`)
    this.o.push(`BT ${letra} 0 Tr ${rgb(color)} rg <${hex}> Tj ET`)
  }
  private pintar(forma: string, p: Pinta, k = 1) {
    if (!p.relleno && !p.trazo) return
    this.o.push(`${p.relleno ? `${rgb(p.relleno)} rg ` : ''}${p.trazo ? `${rgb(p.trazo)} RG ${n2((p.grosor ?? 1) / k)} w ` : ''}${forma} ${p.relleno && p.trazo ? 'B*' : p.relleno ? 'f*' : 'S'}`)
  }
  rect(x: number, y: number, ancho: number, alto: number, p: Pinta) { this.pintar(`${n2(x)} ${n2(y)} ${n2(ancho)} ${n2(alto)} re`, p) }
  circulo(x: number, y: number, r: number, p: Pinta) {
    const k = r * 0.5523, q = (...v: number[]) => v.map(n2).join(' ')
    this.pintar(`${q(x + r, y)} m ${q(x + r, y + k, x + k, y + r, x, y + r)} c ${q(x - k, y + r, x - r, y + k, x - r, y)} c ${q(x - r, y - k, x - k, y - r, x, y - r)} c ${q(x + k, y - r, x + r, y - k, x + r, y)} c h`, p)
  }
  ruta(d: string, x: number, y: number, k: number, p: Pinta) {
    const forma = d.replace(/([ML])(-?[\d.]+),(-?[\d.]+)/g, (_, o, a, b) => `${n2(Number(a))} ${n2(Number(b))} ${o === 'M' ? 'm' : 'l'} `).replace(/Z/g, 'h ')
    this.o.push(`q ${n2(k)} 0 0 ${n2(k)} ${n2(x)} ${n2(y)} cm`); this.pintar(forma, p, k); this.o.push('Q')
  }
  imagen(c: HTMLCanvasElement, x: number, y: number, ancho: number, alto: number) { this.imagenes.push(c); this.o.push(`q ${n2(ancho)} 0 0 ${n2(-alto)} ${n2(x)} ${n2(y + alto)} cm /I${this.imagenes.length} Do Q`) }
  recorte(x: number, y: number, ancho: number, alto: number, dibujar: () => void) { this.o.push(`q ${n2(x)} ${n2(y)} ${n2(ancho)} ${n2(alto)} re W n`); dibujar(); this.o.push('Q') }
  pagina() { this.hojas.push([]) }
  async archivo(): Promise<Blob> {
    const k = 612 / Math.min(this.ancho, this.alto), partes: Uint8Array[] = [], donde: number[] = []
    let largo = 0
    const poner = (x: string | Uint8Array) => { const b = typeof x === 'string' ? new TextEncoder().encode(x) : x; partes.push(b); largo += b.length }
    const objeto = (n: number, cuerpo: string, datos?: Uint8Array) => { donde[n] = largo; poner(`${n} 0 obj\n${cuerpo}\n`); if (datos) { poner('stream\n'); poner(datos); poner('\nendstream\n') } poner('endobj\n') }
    const utf16 = `<feff${[...this.titulo].map((l) => l.codePointAt(0)!.toString(16).padStart(4, '0')).join('')}>`
    poner('%PDF-1.7\n')
    objeto(1, `<< /Type /Catalog /Pages 2 0 R /Lang (${PAIS.idioma}) /ViewerPreferences << /DisplayDocTitle true >> >>`)
    objeto(2, `<< /Type /Pages /Count ${this.hojas.length} /Kids [${this.hojas.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`)
    for (const [i, f] of ['Helvetica', 'Helvetica-Bold'].entries()) objeto(3 + i, `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`)
    objeto(5, `<< /Title ${utf16} /Creator (${SITIO.nombre}) >>`)
    const primera = 6 + this.hojas.length * 2, dibujos = this.imagenes.length ? ` /XObject << ${this.imagenes.map((_, i) => `/I${i + 1} ${primera + i} 0 R`).join(' ')} >>` : ''
    for (const [i, h] of this.hojas.entries()) {
      const crudo = new TextEncoder().encode(`${n2(k)} 0 0 ${n2(-k)} 0 ${n2(this.alto * k)} cm 1 j\n${h.join('\n')}`)
      const datos = new Uint8Array(await new Response(new Blob([crudo]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
      objeto(6 + i * 2, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n2(this.ancho * k)} ${n2(this.alto * k)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${dibujos} >> /Contents ${7 + i * 2} 0 R >>`)
      objeto(7 + i * 2, `<< /Length ${datos.length} /Filter /FlateDecode >>`, datos)
    }
    for (const [i, c] of this.imagenes.entries()) {
      const jpg = await new Promise<Blob>((si, no) => c.toBlob((b) => (b ? si(b) : no(new Error('No se pudo crear la imagen.'))), 'image/jpeg', 0.86)), datos = new Uint8Array(await jpg.arrayBuffer())
      objeto(primera + i, `<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${datos.length} >>`, datos)
    }
    const inicio = largo, total = primera + this.imagenes.length
    poner(`xref\n0 ${total}\n0000000000 65535 f \n${Array.from({ length: total - 1 }, (_, i) => `${String(donde[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${inicio}\n%%EOF`)
    return new Blob(partes as BlobPart[], { type: 'application/pdf' })
  }
}
