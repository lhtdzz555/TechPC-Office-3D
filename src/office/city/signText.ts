// Fit the active font, including fallback fonts used while the page is loading.
export function drawSignLine(
  ctx: CanvasRenderingContext2D, text: string, baseline: number,
  size: number, color: string, inset: number, weight = 700,
) {
  const width = ctx.canvas.width - 2 * inset;
  const font = (px: number) => `${weight} ${px}px "Be Vietnam Pro", Inter, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = font(size);
  const measured = ctx.measureText(text).width;
  if (measured > width) ctx.font = font(Math.floor(size * width / measured));
  ctx.fillStyle = color;
  ctx.fillText(text, ctx.canvas.width / 2, baseline, width);
}

export function drawGateCaptions(ctx: CanvasRenderingContext2D) {
  drawSignLine(ctx, 'TRỤ SỞ TECHPC SMART OFFICE', 91, 64, '#FFFFFF', 48);
  drawSignLine(ctx, 'SHOWROOM PC GAMING & WORKSTATION', 158, 46, '#8BDEFF', 48, 500);
  drawSignLine(ctx, 'BÃI ĐỖ XE →', 225, 44, '#52E4EB', 330);
}
