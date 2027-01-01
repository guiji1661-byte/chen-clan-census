import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { prisma } from '@/lib/db/client';
import { withAuth } from '@/lib/auth/middleware';
import { hasPermission } from '@/lib/auth/permissions';
import { logAudit } from '@/lib/audit';
import { isDemoUser } from '@/lib/demo-data';

const STATUS_LABELS: Record<string, string> = {
  PENDING: '待普查',
  CONFIRMED: '已確認',
  UPDATED: '已更新',
  NOT_FOUND: '查無此人',
  WRONG_ADDRESS: '地址有誤',
  MOVED: '已遷移',
  DECEASED: '已故',
  NEW: '新增',
};

function sanitizeExcelCell(val: string | null | undefined): string {
  if (!val) return '';
  const s = String(val);
  // 防止 Excel 公式注入（Formula Injection）
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF8B5E3C' },
  };
  row.alignment = { vertical: 'middle', horizontal: 'center' };
  row.height = 24;
}

// GET /api/members/export — 匯出 Excel (.xlsx)，?template=1 下載空白匯入範本
export const GET = withAuth(async (request: NextRequest, session) => {
  try {
    const { searchParams } = new URL(request.url);
    const isTemplate = searchParams.get('template') === '1';

    if (!isTemplate && (isDemoUser(session.user) || !hasPermission(session.user, 'exportExcel'))) {
      return NextResponse.json({ error: '您目前沒有匯出 Excel 的權限' }, { status: 403 });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = '宗親普查系統';
    workbook.created = new Date();

    if (isTemplate) {
      const ws = workbook.addWorksheet('匯入範本');
      ws.columns = [
        { header: '序號', key: 'serialNumber', width: 10 },
        { header: '姓名', key: 'name', width: 16 },
        { header: '郵遞區號', key: 'postalCode', width: 12 },
        { header: '縣市', key: 'city', width: 12 },
        { header: '區/鎮/鄉/市', key: 'district', width: 14 },
        { header: '里/村', key: 'village', width: 14 },
        { header: '完整地址', key: 'fullAddress', width: 38 },
        { header: '備用地址類型', key: 'altAddressLabel', width: 14 },
        { header: '備用地址', key: 'altAddress', width: 38 },
        { header: '電話', key: 'phone', width: 16 },
        { header: '聯絡人姓名', key: 'contactName', width: 16 },
        { header: '與原登記人關係', key: 'contactRelation', width: 16 },
        { header: '聯絡人電話', key: 'contactPhone', width: 16 },
        { header: '備註', key: 'note', width: 24 },
      ];
      styleHeaderRow(ws.getRow(1));
      ws.addRow({
        serialNumber: 1,
        name: '陳小明',
        postalCode: '726',
        city: '台南市',
        district: '學甲區',
        village: '中洲里',
        fullAddress: '學甲區中洲里範例路1號',
        altAddressLabel: '通訊地址',
        altAddress: '高雄市三民區範例街2號',
        phone: '0912-345-678',
        contactName: '陳俊銘',
        contactRelation: '長子',
        contactPhone: '0923-456-789',
        note: '此列為範例，匯入前可刪除或替換',
      });
      ws.views = [{ state: 'frozen', ySplit: 1 }];

      const buf = await workbook.xlsx.writeBuffer();
      const filename = encodeURIComponent('宗親名單匯入範本.xlsx');
      return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="import-template.xlsx"; filename*=UTF-8''${filename}`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const search = searchParams.get('search') || '';
    const city = searchParams.get('city') || '';
    const district = searchParams.get('district') || '';
    const status = searchParams.get('status') || '';

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: Record<string, any> = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { contactName: { contains: search, mode: 'insensitive' } },
        { contactPhone: { contains: search, mode: 'insensitive' } },
        { postalCode: { contains: search, mode: 'insensitive' } },
        { district: { contains: search, mode: 'insensitive' } },
        { village: { contains: search, mode: 'insensitive' } },
        { address: { contains: search, mode: 'insensitive' } },
        { altAddress: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { note: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (city) where.city = city;
    if (district) where.district = district;
    if (status) where.surveyStatus = status;

    const members = await prisma.member.findMany({
      where,
      orderBy: [{ city: 'asc' }, { district: 'asc' }, { serialNumber: 'asc' }],
      include: {
        surveyedBy: { select: { displayName: true } },
      },
    });

    // Sheet 1: 統計總覽
    const summarySheet = workbook.addWorksheet('統計總覽');
    summarySheet.columns = [
      { header: '縣市', key: 'city', width: 14 },
      { header: '總筆數', key: 'total', width: 12 },
      { header: '已普查', key: 'surveyed', width: 12 },
      { header: '待普查', key: 'pending', width: 12 },
      { header: '完成率', key: 'rate', width: 12 },
    ];
    styleHeaderRow(summarySheet.getRow(1));

    const cityMap = new Map<string, { total: number; surveyed: number }>();
    for (const m of members) {
      const curr = cityMap.get(m.city) || { total: 0, surveyed: 0 };
      curr.total++;
      if (m.surveyStatus !== 'PENDING') curr.surveyed++;
      cityMap.set(m.city, curr);
    }

    const sortedCities = [...cityMap.entries()].sort((a, b) => b[1].total - a[1].total);
    let totalSurveyed = 0;
    for (const [c, stat] of sortedCities) {
      totalSurveyed += stat.surveyed;
      const pending = stat.total - stat.surveyed;
      const rate = stat.total > 0 ? `${Math.round((stat.surveyed / stat.total) * 100)}%` : '0%';
      summarySheet.addRow({
        city: c,
        total: stat.total,
        surveyed: stat.surveyed,
        pending,
        rate,
      });
    }
    const totalRow = summarySheet.addRow({
      city: '合計',
      total: members.length,
      surveyed: totalSurveyed,
      pending: members.length - totalSurveyed,
      rate: members.length > 0 ? `${Math.round((totalSurveyed / members.length) * 100)}%` : '0%',
    });
    totalRow.font = { bold: true };
    totalRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF0EBE5' },
    };
    summarySheet.views = [{ state: 'frozen', ySplit: 1 }];

    // Sheet 2: 全部名單
    const listSheet = workbook.addWorksheet('全部名單');
    listSheet.columns = [
      { header: '序號', key: 'serialNumber', width: 9 },
      { header: '姓名', key: 'name', width: 16 },
      { header: '郵遞區號', key: 'postalCode', width: 11 },
      { header: '縣市', key: 'city', width: 11 },
      { header: '區/鎮/鄉/市', key: 'district', width: 14 },
      { header: '里/村', key: 'village', width: 14 },
      { header: '完整地址', key: 'fullAddress', width: 38 },
      { header: '備用地址類型', key: 'altAddressLabel', width: 14 },
      { header: '備用地址', key: 'altAddress', width: 38 },
      { header: '電話', key: 'phone', width: 16 },
      { header: '聯絡人姓名', key: 'contactName', width: 16 },
      { header: '與原登記人關係', key: 'contactRelation', width: 16 },
      { header: '聯絡人電話', key: 'contactPhone', width: 16 },
      { header: '備註', key: 'note', width: 22 },
      { header: '普查狀態', key: 'surveyStatus', width: 12 },
      { header: '普查備註', key: 'surveyNote', width: 24 },
      { header: '普查人員', key: 'surveyedBy', width: 14 },
      { header: '普查時間', key: 'surveyedAt', width: 20 },
      { header: '來源工作表', key: 'sourceSheet', width: 14 },
    ];
    styleHeaderRow(listSheet.getRow(1));

    const tz = process.env.APP_TIMEZONE || 'Asia/Taipei';
    for (const m of members) {
      listSheet.addRow({
        serialNumber: m.serialNumber ?? '',
        name: sanitizeExcelCell(m.name),
        postalCode: sanitizeExcelCell(m.postalCode),
        city: sanitizeExcelCell(m.city),
        district: sanitizeExcelCell(m.district),
        village: sanitizeExcelCell(m.village),
        fullAddress: sanitizeExcelCell(m.fullAddress || m.address),
        altAddressLabel: sanitizeExcelCell(m.altAddressLabel),
        altAddress: sanitizeExcelCell(m.altAddress),
        phone: sanitizeExcelCell(m.phone),
        contactName: sanitizeExcelCell(m.contactName),
        contactRelation: sanitizeExcelCell(m.contactRelation),
        contactPhone: sanitizeExcelCell(m.contactPhone),
        note: sanitizeExcelCell(m.note),
        surveyStatus: STATUS_LABELS[m.surveyStatus] || m.surveyStatus,
        surveyNote: sanitizeExcelCell(m.surveyNote),
        surveyedBy: sanitizeExcelCell(m.surveyedBy?.displayName),
        surveyedAt: m.surveyedAt
          ? new Intl.DateTimeFormat('zh-TW', {
              timeZone: tz,
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            }).format(m.surveyedAt)
          : '',
        sourceSheet: sanitizeExcelCell(m.sourceSheet),
      });
    }
    listSheet.views = [{ state: 'frozen', ySplit: 1 }];
    listSheet.autoFilter = {
      from: 'A1',
      to: `S${Math.max(1, members.length + 1)}`,
    };

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    await logAudit({
      action: 'MEMBERS_EXPORTED',
      userId: session.user.id,
      details: {
        count: members.length,
        filters: { search: search || null, city: city || null, district: district || null, status: status || null },
      },
      ip,
    });

    const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
    const labelSuffix = city ? `_${city}` : '';
    const displayName = `宗親普查名單${labelSuffix}_${dateStr}.xlsx`;
    const buf = await workbook.xlsx.writeBuffer();

    return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="members-export-${dateStr}.xlsx"; filename*=UTF-8''${encodeURIComponent(displayName)}`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Export members error:', error);
    return NextResponse.json({ error: '匯出 Excel 失敗' }, { status: 500 });
  }
});
