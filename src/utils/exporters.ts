import type { PayrollRecord, Quotation } from '@shared/types';

function formatVnd(n: number): string {
  return `${Math.round(n).toLocaleString('vi-VN')} đ`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportQuotationPdf(q: Quotation): void {
  const rowsHtml = q.items
    .map(
      (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(item.sku)}</td>
        <td>${escapeHtml(item.name)}</td>
        <td style="text-align:center">${item.qty}</td>
        <td style="text-align:right">${formatVnd(item.snapshotUnitPrice)}</td>
        <td style="text-align:right">${formatVnd(item.snapshotUnitPrice * item.qty)}</td>
      </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Báo giá ${escapeHtml(q.code)} v${q.version}</title>
  <style>
    body { font-family: "Be Vietnam Pro", Arial, sans-serif; color: #17263B; padding: 32px; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #2563EB; padding-bottom: 14px; margin-bottom: 20px; }
    h1 { margin: 0; font-size: 20px; color: #17263B; }
    .meta { font-size: 12px; color: #475569; line-height: 1.6; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
    th, td { border: 1px solid #CBD5E1; padding: 8px; }
    th { background: #17263B; color: #FFFFFF; text-align: left; }
    .summary { margin-top: 18px; width: 320px; margin-left: auto; font-size: 13px; }
    .summary-row { display: flex; justify-content: space-between; padding: 4px 0; }
    .total { font-size: 16px; font-weight: bold; color: #2563EB; border-top: 1px solid #CBD5E1; padding-top: 8px; margin-top: 6px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>CÔNG TY TECHPC — BÁO GIÁ CẤU HÌNH PC</h1>
      <div class="meta">Giám đốc: Lưu Hoàng Thái • Phó giám đốc: Tạ Quang Sơn</div>
    </div>
    <div class="meta" style="text-align:right">
      <div><strong>Mã báo giá:</strong> ${escapeHtml(q.code)} (Phiên bản v${q.version})</div>
      <div><strong>Hồ sơ:</strong> ${escapeHtml(q.caseCode || String(q.caseId))}</div>
      <div><strong>Ngày phát hành:</strong> ${new Date(q.issuedAt || q.createdAt).toLocaleDateString('vi-VN')}</div>
    </div>
  </div>
  <div class="meta">
    <div><strong>Khách hàng:</strong> ${escapeHtml(q.customerName || 'Khách hàng TechPC')}</div>
    <div><strong>Ngân sách dự kiến:</strong> ${formatVnd(q.customerBudget)} • <strong>Trạng thái:</strong> ${escapeHtml(q.status)}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>STT</th><th>SKU</th><th>Tên linh kiện</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="summary">
    <div class="summary-row"><span>Tạm tính linh kiện:</span><span>${formatVnd(q.subtotal)}</span></div>
    <div class="summary-row"><span>Phí dịch vụ lắp ráp &amp; test:</span><span>${formatVnd(q.serviceFee)}</span></div>
    <div class="summary-row"><span>Chiết khấu:</span><span>-${formatVnd(q.discountAmount)}</span></div>
    <div class="summary-row"><span>Thuế VAT (${Math.round(q.taxRate * 100)}%):</span><span>${formatVnd(q.taxAmount)}</span></div>
    <div class="summary-row total"><span>TỔNG THANH TOÁN:</span><span>${formatVnd(q.totalAmount)}</span></div>
  </div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=900,height=700');
  if (w) {
    w.document.write(html);
    w.document.close();
  }
}

export function exportPayslipPdf(p: PayrollRecord): void {
  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Phiếu lương ${escapeHtml(p.employeeCode)} - ${escapeHtml(p.month)}</title>
  <style>
    body { font-family: "Be Vietnam Pro", Arial, sans-serif; color: #17263B; padding: 32px; max-width: 720px; margin: 0 auto; }
    h1 { font-size: 18px; border-bottom: 2px solid #2563EB; padding-bottom: 8px; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px dashed #E2E8F0; font-size: 13px; }
    .net { font-size: 18px; font-weight: bold; color: #16A34A; margin-top: 14px; border-top: 2px solid #17263B; padding-top: 10px; }
  </style>
</head>
<body>
  <h1>PHIẾU LƯƠNG NHÂN VIÊN TECHPC — KỲ ${escapeHtml(p.month)}</h1>
  <div class="row"><span>Mã nhân viên / Họ tên:</span><strong>${escapeHtml(p.employeeCode)} — ${escapeHtml(p.employeeName)}</strong></div>
  <div class="row"><span>Chức vụ / Phòng ban:</span><span>${escapeHtml(p.roleTitle)} (${escapeHtml(p.departmentId)})</span></div>
  <div class="row"><span>Ngày công thực tế / Chuẩn:</span><span>${p.workDays} / ${p.standardDays} ngày</span></div>
  <div class="row"><span>Lương cơ bản:</span><span>${formatVnd(p.baseSalary)}</span></div>
  <div class="row"><span>Lương theo công:</span><span>${formatVnd(p.proratedSalary)}</span></div>
  <div class="row"><span>Phụ cấp:</span><span>${formatVnd(p.allowance)}</span></div>
  <div class="row"><span>Thưởng KPI:</span><span>${formatVnd(p.kpiBonus)}</span></div>
  <div class="row"><span>Hoa hồng doanh số:</span><span>${formatVnd(p.commission)}</span></div>
  <div class="row"><span>Tiền làm thêm (OT):</span><span>${formatVnd(p.overtimePay)}</span></div>
  <div class="row"><span>Khấu trừ hợp lệ (BHXH/BHYT/BHTN):</span><span>-${formatVnd(p.deductions)}</span></div>
  <div class="row net"><span>LƯƠNG THỰC NHẬN:</span><span>${formatVnd(p.netSalary)}</span></div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=800,height=650');
  if (w) {
    w.document.write(html);
    w.document.close();
  }
}

const DEPARTMENT_LABELS_VI: Record<string, string> = {
  ROOM_DIRECTOR: 'Ban Giám đốc',
  ROOM_VICE_DIRECTOR: 'Phó Giám đốc',
  ROOM_RECEPTION: 'Lễ tân & Đón tiếp',
  ROOM_SHOWROOM: 'Showroom PC',
  ROOM_SALES: 'Kinh doanh',
  ROOM_CSKH: 'Chăm sóc khách hàng',
  ROOM_QUOTATION: 'Báo giá',
  ROOM_ACCOUNTING: 'Kế toán & Tài chính',
  ROOM_HR: 'Nhân sự (HR)',
  ROOM_TECH: 'Kỹ thuật phần cứng',
  ROOM_WAREHOUSE: 'Kho linh kiện',
  ROOM_ASSEMBLY: 'Lắp ráp & QA',
  ROOM_WARRANTY: 'Bảo hành & RMA',
  ROOM_MEETING: 'Phòng họp',
  ROOM_PANTRY: 'Pantry',
  ROOM_LOUNGE: 'Khu nghỉ ngơi',
};

const PAYROLL_STATUS_LABELS_VI: Record<string, string> = {
  DRAFT: 'Bản nháp',
  APPROVED: 'Đã phê duyệt',
  PAID: 'Đã chi trả',
};

const DEPARTMENT_ORDER = [
  'ROOM_DIRECTOR',
  'ROOM_VICE_DIRECTOR',
  'ROOM_RECEPTION',
  'ROOM_SHOWROOM',
  'ROOM_SALES',
  'ROOM_CSKH',
  'ROOM_QUOTATION',
  'ROOM_ACCOUNTING',
  'ROOM_HR',
  'ROOM_TECH',
  'ROOM_WAREHOUSE',
  'ROOM_ASSEMBLY',
  'ROOM_WARRANTY',
];

function escapeXml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildPayrollExcelXml(records: PayrollRecord[], month: string): string {
  const sorted = [...records].sort((a, b) => {
    const da = DEPARTMENT_ORDER.indexOf(a.departmentId);
    const db = DEPARTMENT_ORDER.indexOf(b.departmentId);
    const oa = da === -1 ? 99 : da;
    const ob = db === -1 ? 99 : db;
    if (oa !== ob) return oa - ob;
    return a.employeeCode.localeCompare(b.employeeCode);
  });

  const periodDisplay = /^\d{4}-\d{2}$/.test(month)
    ? `${month.slice(5, 7)}/${month.slice(0, 4)}`
    : month;
  const exportDate = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

  const headerRowIndex = 5;
  const firstDataRow = headerRowIndex + 1;
  const lastDataRow = headerRowIndex + sorted.length;

  const colWidths = [42, 66, 68, 150, 128, 148, 98, 66, 102, 86, 86, 86, 88, 104, 88, 108, 92];
  const colsXml = colWidths.map((w) => `<Column ss:Width="${w}"/>`).join('');

  const headers = [
    'STT',
    'Kỳ lương',
    'Mã NV',
    'Họ và tên',
    'Phòng ban',
    'Chức vụ',
    'Lương cơ bản (đ)',
    'Ngày công',
    'Lương theo công (đ)',
    'Phụ cấp (đ)',
    'Thưởng KPI (đ)',
    'Hoa hồng (đ)',
    'Làm thêm OT (đ)',
    'Tổng thu nhập (đ)',
    'Khấu trừ (đ)',
    'Thực nhận (đ)',
    'Trạng thái',
  ];

  const headerCells = headers
    .map((h) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');

  const num = (v: number) => (Number.isFinite(v) ? Math.round(v) : 0);

  const dataRowsXml = sorted
    .map((r, i) => {
      const zebra = i % 2 === 1 ? 'Alt' : '';
      const deptVi = DEPARTMENT_LABELS_VI[r.departmentId] ?? r.departmentId;
      const statusVi = PAYROLL_STATUS_LABELS_VI[r.status] ?? r.status;
      const statusStyle =
        r.status === 'PAID'
          ? 'StatusPaid'
          : r.status === 'APPROVED'
            ? 'StatusApproved'
            : `StatusDraft${zebra}`;
      const workDisplay = `${r.workDays}/${r.standardDays || 26}`;

      return `<Row ss:Height="20">
        <Cell ss:StyleID="Center${zebra}"><Data ss:Type="Number">${i + 1}</Data></Cell>
        <Cell ss:StyleID="Center${zebra}"><Data ss:Type="String">${escapeXml(periodDisplay)}</Data></Cell>
        <Cell ss:StyleID="Code${zebra}"><Data ss:Type="String">${escapeXml(r.employeeCode)}</Data></Cell>
        <Cell ss:StyleID="Text${zebra}"><Data ss:Type="String">${escapeXml(r.employeeName)}</Data></Cell>
        <Cell ss:StyleID="Text${zebra}"><Data ss:Type="String">${escapeXml(deptVi)}</Data></Cell>
        <Cell ss:StyleID="Text${zebra}"><Data ss:Type="String">${escapeXml(r.roleTitle)}</Data></Cell>
        <Cell ss:StyleID="Money${zebra}"><Data ss:Type="Number">${num(r.baseSalary)}</Data></Cell>
        <Cell ss:StyleID="Center${zebra}"><Data ss:Type="String">${escapeXml(workDisplay)}</Data></Cell>
        <Cell ss:StyleID="Money${zebra}"><Data ss:Type="Number">${num(r.proratedSalary)}</Data></Cell>
        <Cell ss:StyleID="Money${zebra}"><Data ss:Type="Number">${num(r.allowance)}</Data></Cell>
        <Cell ss:StyleID="Money${zebra}"><Data ss:Type="Number">${num(r.kpiBonus)}</Data></Cell>
        <Cell ss:StyleID="Money${zebra}"><Data ss:Type="Number">${num(r.commission)}</Data></Cell>
        <Cell ss:StyleID="Money${zebra}"><Data ss:Type="Number">${num(r.overtimePay)}</Data></Cell>
        <Cell ss:StyleID="Gross${zebra}" ss:Formula="=SUM(RC[-5]:RC[-1])"><Data ss:Type="Number">${num(r.proratedSalary + r.allowance + r.kpiBonus + r.commission + r.overtimePay)}</Data></Cell>
        <Cell ss:StyleID="Deduct${zebra}"><Data ss:Type="Number">${num(r.deductions)}</Data></Cell>
        <Cell ss:StyleID="Net${zebra}" ss:Formula="=RC[-2]-RC[-1]"><Data ss:Type="Number">${num(r.netSalary)}</Data></Cell>
        <Cell ss:StyleID="${statusStyle}"><Data ss:Type="String">${escapeXml(statusVi)}</Data></Cell>
      </Row>`;
    })
    .join('\n');

  const sumCol = (colOffset: number, fallback: number) =>
    sorted.length > 0
      ? `ss:Formula="=SUM(R${firstDataRow}C${colOffset}:R${lastDataRow}C${colOffset})"><Data ss:Type="Number">${num(fallback)}</Data>`
      : `><Data ss:Type="Number">0</Data>`;

  const totals = sorted.reduce(
    (acc, r) => ({
      base: acc.base + num(r.baseSalary),
      prorated: acc.prorated + num(r.proratedSalary),
      allowance: acc.allowance + num(r.allowance),
      kpi: acc.kpi + num(r.kpiBonus),
      comm: acc.comm + num(r.commission),
      ot: acc.ot + num(r.overtimePay),
      gross:
        acc.gross +
        num(r.proratedSalary + r.allowance + r.kpiBonus + r.commission + r.overtimePay),
      deduct: acc.deduct + num(r.deductions),
      net: acc.net + num(r.netSalary),
    }),
    { base: 0, prorated: 0, allowance: 0, kpi: 0, comm: 0, ot: 0, gross: 0, deduct: 0, net: 0 },
  );

  // Department summary sheet
  const deptMap = new Map<
    string,
    { label: string; count: number; base: number; bonus: number; deduct: number; net: number }
  >();
  for (const r of sorted) {
    const key = r.departmentId;
    const prev = deptMap.get(key) ?? {
      label: DEPARTMENT_LABELS_VI[key] ?? key,
      count: 0,
      base: 0,
      bonus: 0,
      deduct: 0,
      net: 0,
    };
    prev.count += 1;
    prev.base += num(r.baseSalary);
    prev.bonus += num(r.allowance + r.kpiBonus + r.commission + r.overtimePay);
    prev.deduct += num(r.deductions);
    prev.net += num(r.netSalary);
    deptMap.set(key, prev);
  }
  const deptRows = [...deptMap.values()];
  const deptRowsXml = deptRows
    .map((d, i) => {
      const z = i % 2 === 1 ? 'Alt' : '';
      return `<Row ss:Height="20">
        <Cell ss:StyleID="Center${z}"><Data ss:Type="Number">${i + 1}</Data></Cell>
        <Cell ss:StyleID="Text${z}"><Data ss:Type="String">${escapeXml(d.label)}</Data></Cell>
        <Cell ss:StyleID="Center${z}"><Data ss:Type="Number">${d.count}</Data></Cell>
        <Cell ss:StyleID="Money${z}"><Data ss:Type="Number">${d.base}</Data></Cell>
        <Cell ss:StyleID="Money${z}"><Data ss:Type="Number">${d.bonus}</Data></Cell>
        <Cell ss:StyleID="Deduct${z}"><Data ss:Type="Number">${d.deduct}</Data></Cell>
        <Cell ss:StyleID="Net${z}"><Data ss:Type="Number">${d.net}</Data></Cell>
      </Row>`;
    })
    .join('\n');

  const deptLastRow = 4 + deptRows.length;

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:html="http://www.w3.org/TR/REC-html40">
  <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
    <Title>Bảng Lương TechPC Kỳ ${escapeXml(periodDisplay)}</Title>
    <Author>TechPC Autonomous Enterprise</Author>
  </DocumentProperties>
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Font ss:FontName="Arial" ss:Size="10" ss:Color="#17263B"/>
      <Alignment ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="Company">
      <Font ss:FontName="Arial" ss:Size="11" ss:Bold="1" ss:Color="#2563EB"/>
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="Title">
      <Font ss:FontName="Arial" ss:Size="15" ss:Bold="1" ss:Color="#0F172A"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="Subtitle">
      <Font ss:FontName="Arial" ss:Size="10" ss:Italic="1" ss:Color="#475569"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="Header">
      <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#17263B" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#2563EB"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#17263B"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#334155"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#334155"/>
      </Borders>
    </Style>
    <Style ss:ID="Text">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="TextAlt" ss:Parent="Text">
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="Center" ss:Parent="Text">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="CenterAlt" ss:Parent="Center">
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="Code" ss:Parent="Center">
      <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#1D4ED8"/>
    </Style>
    <Style ss:ID="CodeAlt" ss:Parent="Code">
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="Money" ss:Parent="Text">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <NumberFormat ss:Format="#,##0"/>
    </Style>
    <Style ss:ID="MoneyAlt" ss:Parent="Money">
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="Gross" ss:Parent="Money">
      <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#EFF6FF" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="GrossAlt" ss:Parent="Gross"/>
    <Style ss:ID="Deduct" ss:Parent="Money">
      <Font ss:FontName="Arial" ss:Size="10" ss:Color="#B91C1C"/>
    </Style>
    <Style ss:ID="DeductAlt" ss:Parent="Deduct">
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="Net" ss:Parent="Money">
      <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#15803D"/>
      <Interior ss:Color="#ECFDF5" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="NetAlt" ss:Parent="Net"/>
    <Style ss:ID="StatusDraft" ss:Parent="Center">
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1" ss:Color="#92400E"/>
      <Interior ss:Color="#FEF3C7" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="StatusDraftAlt" ss:Parent="StatusDraft"/>
    <Style ss:ID="StatusApproved" ss:Parent="Center">
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1" ss:Color="#1E40AF"/>
      <Interior ss:Color="#DBEAFE" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="StatusPaid" ss:Parent="Center">
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1" ss:Color="#166534"/>
      <Interior ss:Color="#DCFCE7" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="TotalLabel">
      <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#17263B"/>
        <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#17263B"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/>
      </Borders>
    </Style>
    <Style ss:ID="TotalMoney" ss:Parent="TotalLabel">
      <NumberFormat ss:Format="#,##0"/>
    </Style>
    <Style ss:ID="TotalNet" ss:Parent="TotalMoney">
      <Font ss:FontName="Arial" ss:Size="11" ss:Bold="1" ss:Color="#14532D"/>
      <Interior ss:Color="#BBF7D0" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="SignTitle">
      <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="SignSub">
      <Font ss:FontName="Arial" ss:Size="9" ss:Italic="1" ss:Color="#64748B"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
    </Style>
  </Styles>

  <Worksheet ss:Name="Bảng lương chi tiết">
    <Table ss:ExpandedColumnCount="17">
      ${colsXml}
      <Row ss:Height="20">
        <Cell ss:MergeAcross="16" ss:StyleID="Company"><Data ss:Type="String">CÔNG TY TNHH CÔNG NGHỆ TECHPC — HỆ THỐNG QUẢN TRỊ NHÂN SỰ &amp; TIỀN LƯƠNG</Data></Cell>
      </Row>
      <Row ss:Height="28">
        <Cell ss:MergeAcross="16" ss:StyleID="Title"><Data ss:Type="String">BẢNG THANH TOÁN LƯƠNG NHÂN VIÊN — KỲ ${escapeXml(periodDisplay)}</Data></Cell>
      </Row>
      <Row ss:Height="18">
        <Cell ss:MergeAcross="16" ss:StyleID="Subtitle"><Data ss:Type="String">Tổng số nhân sự: ${sorted.length} người  •  Đơn vị tính: Việt Nam Đồng (VNĐ)  •  Ngày xuất: ${escapeXml(exportDate)}</Data></Cell>
      </Row>
      <Row ss:Height="8"/>
      <Row ss:Height="32">
        ${headerCells}
      </Row>
      ${dataRowsXml}
      <Row ss:Height="24">
        <Cell ss:MergeAcross="5" ss:StyleID="TotalLabel"><Data ss:Type="String">TỔNG CỘNG TOÀN CÔNG TY (${sorted.length} NHÂN SỰ):</Data></Cell>
        <Cell ss:StyleID="TotalMoney" ${sumCol(7, totals.base)}</Cell>
        <Cell ss:StyleID="TotalLabel"><Data ss:Type="String">—</Data></Cell>
        <Cell ss:StyleID="TotalMoney" ${sumCol(9, totals.prorated)}</Cell>
        <Cell ss:StyleID="TotalMoney" ${sumCol(10, totals.allowance)}</Cell>
        <Cell ss:StyleID="TotalMoney" ${sumCol(11, totals.kpi)}</Cell>
        <Cell ss:StyleID="TotalMoney" ${sumCol(12, totals.comm)}</Cell>
        <Cell ss:StyleID="TotalMoney" ${sumCol(13, totals.ot)}</Cell>
        <Cell ss:StyleID="TotalMoney" ${sumCol(14, totals.gross)}</Cell>
        <Cell ss:StyleID="TotalMoney" ${sumCol(15, totals.deduct)}</Cell>
        <Cell ss:StyleID="TotalNet" ${sumCol(16, totals.net)}</Cell>
        <Cell ss:StyleID="TotalLabel"><Data ss:Type="String">VNĐ</Data></Cell>
      </Row>
      <Row ss:Height="18"/>
      <Row ss:Height="18">
        <Cell ss:MergeAcross="4" ss:StyleID="SignTitle"><Data ss:Type="String">NGƯỜI LẬP BIỂU</Data></Cell>
        <Cell ss:MergeAcross="5" ss:StyleID="SignTitle"><Data ss:Type="String">KẾ TOÁN TRƯỞNG</Data></Cell>
        <Cell ss:MergeAcross="5" ss:StyleID="SignTitle"><Data ss:Type="String">GIÁM ĐỐC PHÊ DUYỆT</Data></Cell>
      </Row>
      <Row ss:Height="16">
        <Cell ss:MergeAcross="4" ss:StyleID="SignSub"><Data ss:Type="String">(Ký và ghi rõ họ tên)</Data></Cell>
        <Cell ss:MergeAcross="5" ss:StyleID="SignSub"><Data ss:Type="String">(Ký và ghi rõ họ tên)</Data></Cell>
        <Cell ss:MergeAcross="5" ss:StyleID="SignSub"><Data ss:Type="String">(Ký tên, đóng dấu)</Data></Cell>
      </Row>
    </Table>
    <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
      <PageSetup>
        <Layout x:Orientation="Landscape"/>
        <PageMargins x:Bottom="0.4" x:Left="0.3" x:Right="0.3" x:Top="0.4"/>
      </PageSetup>
      <FitToPage/>
      <Print>
        <FitWidth>1</FitWidth>
        <FitHeight>0</FitHeight>
      </Print>
      <FreezePanes/>
      <FrozenNoSplit/>
      <SplitHorizontal>${headerRowIndex}</SplitHorizontal>
      <TopRowBottomPane>${headerRowIndex}</TopRowBottomPane>
      <ActivePane>2</ActivePane>
    </WorksheetOptions>
    <AutoFilter x:Range="R${headerRowIndex}C1:R${Math.max(headerRowIndex, lastDataRow)}C17" xmlns="urn:schemas-microsoft-com:office:excel"/>
  </Worksheet>

  <Worksheet ss:Name="Tổng hợp phòng ban">
    <Table ss:ExpandedColumnCount="7">
      <Column ss:Width="44"/>
      <Column ss:Width="190"/>
      <Column ss:Width="80"/>
      <Column ss:Width="125"/>
      <Column ss:Width="135"/>
      <Column ss:Width="115"/>
      <Column ss:Width="135"/>
      <Row ss:Height="26">
        <Cell ss:MergeAcross="6" ss:StyleID="Title"><Data ss:Type="String">TỔNG HỢP QUỸ LƯƠNG THEO PHÒNG BAN — KỲ ${escapeXml(periodDisplay)}</Data></Cell>
      </Row>
      <Row ss:Height="18">
        <Cell ss:MergeAcross="6" ss:StyleID="Subtitle"><Data ss:Type="String">Công ty TNHH Công nghệ TechPC  •  Đơn vị tính: VNĐ</Data></Cell>
      </Row>
      <Row ss:Height="8"/>
      <Row ss:Height="28">
        <Cell ss:StyleID="Header"><Data ss:Type="String">STT</Data></Cell>
        <Cell ss:StyleID="Header"><Data ss:Type="String">Phòng ban</Data></Cell>
        <Cell ss:StyleID="Header"><Data ss:Type="String">Số nhân sự</Data></Cell>
        <Cell ss:StyleID="Header"><Data ss:Type="String">Tổng lương CB</Data></Cell>
        <Cell ss:StyleID="Header"><Data ss:Type="String">Phụ cấp + Thưởng + OT</Data></Cell>
        <Cell ss:StyleID="Header"><Data ss:Type="String">Tổng khấu trừ</Data></Cell>
        <Cell ss:StyleID="Header"><Data ss:Type="String">Tổng thực nhận</Data></Cell>
      </Row>
      ${deptRowsXml}
      <Row ss:Height="24">
        <Cell ss:MergeAcross="1" ss:StyleID="TotalLabel"><Data ss:Type="String">TỔNG CỘNG:</Data></Cell>
        <Cell ss:StyleID="TotalLabel" ss:Formula="=SUM(R5C3:R${deptLastRow}C3)"><Data ss:Type="Number">${sorted.length}</Data></Cell>
        <Cell ss:StyleID="TotalMoney" ss:Formula="=SUM(R5C4:R${deptLastRow}C4)"><Data ss:Type="Number">${totals.base}</Data></Cell>
        <Cell ss:StyleID="TotalMoney" ss:Formula="=SUM(R5C5:R${deptLastRow}C5)"><Data ss:Type="Number">${totals.allowance + totals.kpi + totals.comm + totals.ot}</Data></Cell>
        <Cell ss:StyleID="TotalMoney" ss:Formula="=SUM(R5C6:R${deptLastRow}C6)"><Data ss:Type="Number">${totals.deduct}</Data></Cell>
        <Cell ss:StyleID="TotalNet" ss:Formula="=SUM(R5C7:R${deptLastRow}C7)"><Data ss:Type="Number">${totals.net}</Data></Cell>
      </Row>
    </Table>
    <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
      <PageSetup>
        <Layout x:Orientation="Portrait"/>
      </PageSetup>
      <FreezePanes/>
      <FrozenNoSplit/>
      <SplitHorizontal>4</SplitHorizontal>
      <TopRowBottomPane>4</TopRowBottomPane>
    </WorksheetOptions>
  </Worksheet>
</Workbook>`.replace(/ \/><\/Cell>/g, '/>').replace(/<\/Data> <\/Cell>/g, '</Data></Cell>');
}

export function exportPayrollExcelCsv(records: PayrollRecord[], month: string): void {
  const xml = buildPayrollExcelXml(records, month);
  const blob = new Blob([xml], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TechPC_BangLuong_${month}.xls`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
