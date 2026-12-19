import { IS_REALTOR_EDITION } from '../edition';
import { formatPrice, formatPricePerSotka, type LocationItem, type PlotItem, type SiteConfig } from '../data/catalog';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/[.,;:\s]+$/, '') + '…';
  }
  return lines;
}

export async function downloadPlotPresentationCard(
  location: LocationItem,
  plot: PlotItem,
  siteConfig: SiteConfig
): Promise<void> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  // Top emerald header bar
  ctx.fillStyle = '#0F4C3A';
  ctx.fillRect(0, 0, W, 118);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 32px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText(siteConfig.brand || 'Участки ИЖС в Казани', 56, 58);

  ctx.fillStyle = '#A7F3D0';
  ctx.font = '500 22px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText(location.district + ' · ' + location.driveTime, 56, 94);

  // Main photo area
  const photoY = 148;
  const photoH = 500;
  const photoX = 56;
  const photoW = W - 112;

  ctx.save();
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 24);
  ctx.clip();

  const photoSrc = plot.photos[0]?.src || location.coverPhoto;
  const img = photoSrc ? await loadImage(photoSrc) : null;
  if (img) {
    const scale = Math.max(photoW / img.width, photoH / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, photoX + (photoW - dw) / 2, photoY + (photoH - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(photoX, photoY, photoW, photoH);
  }
  ctx.restore();

  // Title + Price block
  let y = photoY + photoH + 56;
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 40px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText(`${location.shortName} · ${plot.title}`, 56, y);

  y += 58;
  ctx.fillStyle = '#0F4C3A';
  ctx.font = '800 50px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText(formatPrice(plot.price), 56, y);

  const sotokLabel = `${String(plot.areaSotok).replace('.', ',')} соток · ИЖС`;
  const perSotka = formatPricePerSotka(plot.price, plot.areaSotok);
  ctx.fillStyle = '#475569';
  ctx.font = '600 26px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText(`${sotokLabel}   |   ${perSotka}`, 56, y + 42);

  // Cadastre pill
  y += 72;
  drawRoundedRect(ctx, 56, y, W - 112, 60, 14);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.fillStyle = '#065F46';
  ctx.font = '600 24px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText(`Кадастровый номер: ${plot.cadastre}`, 80, y + 38);

  // Communications
  y += 96;
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 24px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText('Коммуникации и подъезд:', 56, y);

  y += 36;
  ctx.fillStyle = '#334155';
  ctx.font = '500 22px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const commParts = [
    plot.communications.gas?.trim() ? `Газ: ${plot.communications.gas}` : '',
    `Свет: ${plot.communications.electricity}`,
    `Дорога: ${plot.communications.road}`,
  ].filter(Boolean);
  for (const line of commParts) {
    const wrapped = wrapText(ctx, `• ${line}`, W - 120, 2);
    for (const wl of wrapped) {
      ctx.fillText(wl, 56, y);
      y += 30;
    }
  }

  // Highlights (top 2)
  y += 14;
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 24px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText('Преимущества:', 56, y);
  y += 34;
  ctx.fillStyle = '#334155';
  ctx.font = '500 22px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  for (const h of plot.highlights.slice(0, 2)) {
    const wrapped = wrapText(ctx, `✓ ${h}`, W - 120, 2);
    for (const wl of wrapped) {
      ctx.fillText(wl, 56, y);
      y += 30;
    }
  }

  // Bottom footer bar
  const footerH = 112;
  const footerY = H - footerH;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, footerY, W, footerH);

  const shareUrl = `${window.location.origin}${window.location.pathname}#/plot/${plot.id}`;
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '500 22px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText('Карта, границы и документы на сайте:', 56, footerY + 42);

  ctx.fillStyle = '#6EE7B7';
  ctx.font = '700 24px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText(shareUrl.replace(/^https?:\/\//, ''), 56, footerY + 78);

  if (!IS_REALTOR_EDITION && siteConfig.phoneDisplay) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 30px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(siteConfig.phoneDisplay, W - 56, footerY + 66);
    ctx.textAlign = 'left';
  }

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `uchastok-${plot.id}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
