import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { prisma } from '@/lib/db/client';
import { withAuth, canEditMember } from '@/lib/auth/middleware';
import { hasPermission } from '@/lib/auth/permissions';
import { logAudit } from '@/lib/audit';
import { isDemoUser } from '@/lib/demo-data';

const SKIP_SHEETS = new Set(['統計總覽', '資料品質報告']);

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const STATUS_FROM_LABEL: Record<string, 'PENDING' | 'CONFIRMED' | 'UPDATED' | 'NOT_FOUND' | 'WRONG_ADDRESS' | 'MOVED' | 'DECEASED' | 'NEW'> = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  UPDATED: 'UPDATED',
  NOT_FOUND: 'NOT_FOUND',
  WRONG_ADDRESS: 'WRONG_ADDRESS',
  MOVED: 'MOVED',
  DECEASED: 'DECEASED',
  NEW: 'NEW',
  待普查: 'PENDING',
  已確認: 'CONFIRMED',
  地址正確: 'CONFIRMED',
  已更新: 'UPDATED',
  資料已更新: 'UPDATED',
  查無此人: 'NOT_FOUND',
  地址有誤: 'WRONG_ADDRESS',
  已遷移: 'MOVED',
  已故: 'DECEASED',
  新增: 'NEW',
};

function cellText(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('richText' in v && Array.isArray(v.richText)) {
      return v.richText.map((p) => p.text).join('').trim();
    }
    if ('result' in v) return String(v.result ?? '').trim();
    if ('text' in v) return String(v.text ?? '').trim();
  }
  return String(v).trim();
}

interface ParsedRow {
  serialNumber: number | null;
  name: string;
  postalCode: string | null;
  city: string;
  district: string | null;
  village: string | null;
  address: string;
  fullAddress: string;
  altAddressLabel: string | null;
  altAddress: string | null;
  phone: string | null;
  contactName: string | null;
  contactRelation: string | null;
  contactPhone: string | null;
  note: string | null;
  surveyNote: string | null;
  surveyStatus: 'PENDING' | 'CONFIRMED' | 'UPDATED' | 'NOT_FOUND' | 'WRONG_ADDRESS' | 'MOVED' | 'DECEASED' | 'NEW';
  sourceSheet: string;
}

// POST /api/members/import — 解析或匯入 Excel (.xlsx)
export const POST = withAuth(async (request: NextRequest, session) => {
  try {
    if (isDemoUser(session.user) || !hasPermission(session.user, 'importExcel')) {
      return NextResponse.json({ error: '您目前沒有匯入 Excel 的權限' }, { status: 403 });
    }
    const formData = await request.formData();
    const file = formData.get('file');
    const mode = String(formData.get('mode') || 'preview');
    const skipDuplicates = String(formData.get('skipDuplicates') ?? 'true') !== 'false';

    if (!(file instanceof File)) {
      return NextResponse.json({ error: '請選擇 .xlsx Excel 檔案' }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      return NextResponse.json({ error: '目前僅支援 .xlsx 格式的 Excel 檔案' }, { status: 400 });
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: '檔案大小不可超過 10 MB' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(arrayBuffer);

    const parsedRows: ParsedRow[] = [];
    const skippedSheets: string[] = [];
    let invalidCount = 0;
    let unauthorizedCount = 0;
    const unauthorizedCities = new Set<string>();

    for (const worksheet of workbook.worksheets) {
      const sheetName = worksheet.name.trim();
      if (SKIP_SHEETS.has(sheetName)) {
        skippedSheets.push(sheetName);
        continue;
      }

      // 動態偵測標題列（前 10 列內找包含「姓名」的非合併儲存格）
      let headerRowNum = -1;
      for (let r = 1; r <= Math.min(10, worksheet.rowCount); r++) {
        const row = worksheet.getRow(r);
        for (let c = 1; c <= Math.min(20, worksheet.columnCount); c++) {
          const cell = row.getCell(c);
          if (cell.isMerged && cell.master && cell.master.address !== cell.address) continue;
          if (cellText(cell) === '姓名') {
            headerRowNum = r;
            break;
          }
        }
        if (headerRowNum !== -1) break;
      }

      if (headerRowNum === -1) {
        skippedSheets.push(sheetName);
        continue;
      }

      const headerRow = worksheet.getRow(headerRowNum);
      const colMap: Record<string, number> = {};
      for (let c = 1; c <= Math.min(20, worksheet.columnCount); c++) {
        const val = cellText(headerRow.getCell(c));
        if (val === '序號') colMap.serial = c;
        else if (val === '姓名') colMap.name = c;
        else if (val.includes('郵遞區號')) colMap.postalCode = c;
        else if (val === '縣市') colMap.city = c;
        else if (val === '區/鎮/鄉/市' || val === '行政區' || val === '區域') colMap.district = c;
        else if (val === '里/村' || val === '里村' || val === '里') colMap.village = c;
        else if (val.includes('備用地址類型') || val.includes('第二地址類型')) colMap.altAddressLabel = c;
        else if (val.includes('備用地址') || val.includes('第二地址') || val.includes('通訊地址')) colMap.altAddress = c;
        else if (val.includes('完整地址') || val === '地址') colMap.fullAddress = c;
        else if (val.includes('聯絡人電話') || val.includes('二代電話')) colMap.contactPhone = c;
        else if (val.includes('電話')) colMap.phone = c;
        else if (val.includes('聯絡人姓名') || val.includes('二代姓名') || val === '聯絡人') colMap.contactName = c;
        else if (val.includes('關係')) colMap.contactRelation = c;
        else if (val === '備註') colMap.note = c;
        else if (val === '普查備註') colMap.surveyNote = c;
        else if (val === '普查狀態' || val === '狀態') colMap.surveyStatus = c;
        else if (val === '來源工作表') colMap.sourceSheet = c;
      }

      if (!colMap.name) {
        skippedSheets.push(sheetName);
        continue;
      }

      for (let r = headerRowNum + 1; r <= worksheet.rowCount; r++) {
        const row = worksheet.getRow(r);
        const firstCell = row.getCell(1);
        if (firstCell.isMerged && firstCell.master && firstCell.master.address !== firstCell.address) continue;
        const firstVal = cellText(firstCell);
        if (firstVal.startsWith('▶') || firstVal.startsWith('►')) continue;

        const nameCell = row.getCell(colMap.name);
        if (nameCell.isMerged && nameCell.master && nameCell.master.address !== nameCell.address) continue;
        const name = cellText(nameCell);
        if (!name) continue;

        const serialRaw = colMap.serial ? cellText(row.getCell(colMap.serial)) : '';
        if (serialRaw && isNaN(Number(serialRaw))) continue;

        const getCol = (key: string): string | null => {
          const idx = colMap[key];
          if (!idx) return null;
          const t = cellText(row.getCell(idx));
          return t || null;
        };

        // 縣市優先讀「縣市」欄；若無此欄，則使用工作表名稱（相容分縣市工作簿）
        const city = getCol('city') || (['匯入範本', '全部名單', 'Sheet1'].includes(sheetName) ? null : sheetName);
        const district = getCol('district');
        const village = getCol('village');
        const rawAddr = getCol('fullAddress');
        const altAddressLabel = getCol('altAddressLabel');
        const altAddress = getCol('altAddress');
        const postalCode = getCol('postalCode');
        const phone = getCol('phone');
        const contactName = getCol('contactName');
        const contactRelation = getCol('contactRelation');
        const contactPhone = getCol('contactPhone');
        const note = getCol('note');
        const surveyNote = getCol('surveyNote');
        const statusRaw = getCol('surveyStatus');
        const sourceSheet = getCol('sourceSheet') || sheetName;

        if (!city) {
          invalidCount++;
          continue;
        }

        const address = rawAddr || `${district || ''}${village || ''}`.trim();
        if (!address) {
          invalidCount++;
          continue;
        }

        const fullAddress = rawAddr || `${city}${district || ''}${village || ''}`;

        if (!canEditMember(session.user, { city, district })) {
          unauthorizedCount++;
          unauthorizedCities.add(city);
          continue;
        }

        const surveyStatus = (statusRaw && STATUS_FROM_LABEL[statusRaw]) || 'PENDING';
        const serialNumber = serialRaw ? parseInt(serialRaw, 10) : null;

        parsedRows.push({
          serialNumber: Number.isFinite(serialNumber) ? serialNumber : null,
          name,
          postalCode,
          city,
          district,
          village,
          address,
          fullAddress,
          altAddressLabel,
          altAddress,
          phone,
          contactName,
          contactRelation,
          contactPhone,
          note,
          surveyNote,
          surveyStatus,
          sourceSheet,
        });
      }
    }

    // 依縣市統計
    const cityCountMap = new Map<string, number>();
    for (const r of parsedRows) {
      cityCountMap.set(r.city, (cityCountMap.get(r.city) || 0) + 1);
    }
    const cityBreakdown = [...cityCountMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([city, count]) => ({ city, count }));

    // 若要求跳過重複，比對資料庫現有 (city + name + fullAddress)
    let toInsert = parsedRows;
    let duplicateCount = 0;

    if (skipDuplicates && parsedRows.length > 0) {
      const targetCities = [...cityCountMap.keys()];
      const existingRows = await prisma.member.findMany({
        where: { city: { in: targetCities } },
        select: { city: true, name: true, fullAddress: true },
      });
      const existingKeys = new Set(
        existingRows.map((e) => `${e.city}||${e.name}||${e.fullAddress}`)
      );

      const seenInBatch = new Set<string>();
      toInsert = [];
      for (const r of parsedRows) {
        const key = `${r.city}||${r.name}||${r.fullAddress}`;
        if (existingKeys.has(key) || seenInBatch.has(key)) {
          duplicateCount++;
          continue;
        }
        seenInBatch.add(key);
        toInsert.push(r);
      }
    }

    if (mode !== 'commit') {
      return NextResponse.json({
        mode: 'preview',
        fileName: file.name,
        totalDetected: parsedRows.length + invalidCount + unauthorizedCount,
        validCount: parsedRows.length,
        willImportCount: toInsert.length,
        duplicateCount,
        invalidCount,
        unauthorizedCount,
        unauthorizedCities: [...unauthorizedCities],
        skippedSheets,
        cityBreakdown,
        sample: toInsert.slice(0, 5).map((r) => ({
          name: r.name,
          city: r.city,
          district: r.district,
          fullAddress: r.fullAddress,
          phone: r.phone,
        })),
      });
    }

    // 確認寫入資料庫（分批 100 筆寫入，不覆蓋或刪除既有資料）
    let importedCount = 0;
    if (toInsert.length > 0) {
      const maxSerialAgg = await prisma.member.aggregate({
        _max: { serialNumber: true },
      });
      let nextSerial = (maxSerialAgg._max.serialNumber || 0) + 1;

      for (let i = 0; i < toInsert.length; i += 100) {
        const batch = toInsert.slice(i, i + 100).map((r) => ({
          serialNumber: r.serialNumber ?? nextSerial++,
          name: r.name,
          postalCode: r.postalCode,
          city: r.city,
          district: r.district,
          village: r.village,
          address: r.address,
          fullAddress: r.fullAddress,
          altAddressLabel: r.altAddressLabel,
          altAddress: r.altAddress,
          phone: r.phone,
          contactName: r.contactName,
          contactRelation: r.contactRelation,
          contactPhone: r.contactPhone,
          note: r.note,
          surveyNote: r.surveyNote,
          surveyStatus: r.surveyStatus,
          sourceSheet: r.sourceSheet,
          reportCode: crypto.randomBytes(6).toString('hex'),
          version: 1,
        }));
        const created = await prisma.member.createMany({ data: batch });
        importedCount += created.count;
      }
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    await logAudit({
      action: 'MEMBERS_IMPORTED',
      userId: session.user.id,
      details: {
        fileName: file.name,
        importedCount,
        duplicateCount,
        invalidCount,
        unauthorizedCount,
        skipDuplicates,
      },
      ip,
    });

    return NextResponse.json({
      mode: 'commit',
      importedCount,
      duplicateCount,
      invalidCount,
      unauthorizedCount,
      unauthorizedCities: [...unauthorizedCities],
    });
  } catch (error) {
    console.error('Import members error:', error);
    return NextResponse.json({ error: '解析或匯入 Excel 失敗，請確認檔案格式' }, { status: 500 });
  }
});
